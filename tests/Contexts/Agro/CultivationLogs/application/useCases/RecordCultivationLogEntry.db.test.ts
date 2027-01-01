import { asClass, asValue } from 'awilix';

import type { AnomalyRepository } from '../../../../../../src/Contexts/Agro/Anomalies/domain/repositories/interfaces/AnomalyRepository.js';
import { MongoAnomalyRepository } from '../../../../../../src/Contexts/Agro/Anomalies/infrastructure/persistence/MongoAnomalyRepository.js';
import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import type { BedRepository } from '../../../../../../src/Contexts/Agro/Beds/domain/repositories/interfaces/BedRepository.js';
import { LogEntryComposer } from '../../../../../../src/Contexts/Agro/CultivationLogs/application/services/LogEntryComposer.js';
import { RecordCultivationLogEntry } from '../../../../../../src/Contexts/Agro/CultivationLogs/application/useCases/index.js';
import type { RecordCultivationLogEntryInput } from '../../../../../../src/Contexts/Agro/CultivationLogs/application/useCases/interfaces/RecordCultivationLogEntryInput.js';
import type {
  CultivationLogEntryPrimitives,
  CultivationLogType
} from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/types/index.js';
import { MongoCultivationLogEntryRepository } from '../../../../../../src/Contexts/Agro/CultivationLogs/infrastructure/persistence/MongoCultivationLogEntryRepository.js';
import type { MongoCultivationLogEntryDocument } from '../../../../../../src/Contexts/Agro/CultivationLogs/infrastructure/persistence/types/MongoCultivationLogEntryDocument.js';
import type { GardenInputRepository } from '../../../../../../src/Contexts/Agro/GardenInputs/domain/repositories/interfaces/GardenInputRepository.js';
import { MongoGardenInputRepository } from '../../../../../../src/Contexts/Agro/GardenInputs/infrastructure/persistence/MongoGardenInputRepository.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import { CropEndReason } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import type { PlantInstanceRepository } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/repositories/interfaces/PlantInstanceRepository.js';
import type { Plant } from '../../../../../../src/Contexts/Agro/Plants/domain/entities/Plant.js';
import { randomPlantId } from '../../../../../../src/Contexts/Agro/Plants/domain/PlantId.js';
import type { PlantRepository } from '../../../../../../src/Contexts/Agro/Plants/domain/repositories/interfaces/PlantRepository.js';
import { PlantQueryMapper } from '../../../../../../src/Contexts/Agro/Plants/infrastructure/persistence/mongo/mappers/PlantQueryMapper.js';
import { MongoPlantRepository } from '../../../../../../src/Contexts/Agro/Plants/infrastructure/persistence/mongo/MongoPlantRepository.js';
import { createUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import type { OutboxRepository } from '../../../../../../src/Contexts/shared/application/outbox/index.js';
import {
  DomainConflictException,
  DomainNotFoundException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { toMongoId } from '../../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { rejectedArgumentErrorsOf } from '../../../../shared/fixtures/invalidArgumentErrorsOf.js';
import { AnomalyScenarios } from '../../../Anomalies/domain/mothers/AnomalyScenarios.js';
import { BedFactory } from '../../../Beds/domain/mothers/BedFactory.js';
import { GardenInputMother } from '../../../GardenInputs/domain/mothers/GardenInputMother.js';
import { gardenAccessComponents } from '../../../LocationSharing/fixtures/gardenAccessComponents.js';
import { storedSharedGarden } from '../../../LocationSharing/fixtures/storedSharedGarden.js';
import { PlantInstanceMother } from '../../../PlantInstances/domain/mothers/PlantInstanceMother.js';
import { PlantFactory } from '../../../Plants/domain/mothers/PlantFactory.js';
import { CultivationLogEntryMother } from '../../domain/mothers/CultivationLogEntryMother.js';

const NOW = CultivationLogEntryMother.RECORDED_AT;
const TODAY = CultivationLogEntryMother.DEFAULT_DAY;

const { GARDEN_INPUT_SLUG, ANOMALY_SLUG } = CultivationLogEntryMother;

class ForcedFailure extends Error {}

describe('RecordCultivationLogEntry with stored gardens', () => {
  let context: DbTestContext;
  let useCase: RecordCultivationLogEntry;
  let activePlant: Plant;

  beforeAll(async () => {
    context = await createDbTestContext({
      ...gardenAccessComponents(),
      anomalyRepository: asClass(MongoAnomalyRepository).singleton(),
      clock: asValue(() => NOW),
      cultivationLogEntryRepository: asClass(
        MongoCultivationLogEntryRepository
      ).singleton(),
      gardenInputRepository: asClass(MongoGardenInputRepository).singleton(),
      logEntryComposer: asClass(LogEntryComposer).singleton(),
      plantQueryMapper: asClass(PlantQueryMapper).singleton(),
      plantRepository: asClass(MongoPlantRepository).singleton(),
      recordCultivationLogEntry: asClass(RecordCultivationLogEntry)
    });
    useCase = context.container.resolve('recordCultivationLogEntry');
  });

  beforeEach(async () => {
    await context.reset();
    activePlant = await storedPlant(PlantFactory.create());
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await context.close();
  });

  const documents = () =>
    context.db.collection('cultivation_log_entries').find().toArray();

  const stagedEvents = () => context.db.collection('outbox').find().toArray();

  const entriesOf = async (
    userId: string
  ): Promise<CultivationLogEntryPrimitives[]> =>
    (
      await context.container
        .resolve('cultivationLogEntryRepository')
        .findAllOwnedBy(userId)
    ).map((entry) => entry.toPrimitives());

  const storedBed = async (
    overrides: Parameters<typeof BedFactory.create>[0] = {}
  ): Promise<Bed> => {
    const bed = BedFactory.create(overrides);
    await context.container.resolve<BedRepository>('bedRepository').save(bed);
    return bed;
  };

  const storedPlant = async (plant: Plant): Promise<Plant> => {
    await context.container
      .resolve<PlantRepository>('plantRepository')
      .save(plant);
    return plant;
  };

  const storedCrop = async (crop: PlantInstance): Promise<PlantInstance> => {
    await context.container.resolve('plantInstanceRepository').save(crop);
    return crop;
  };

  const storedCatalog = async () => {
    const gardenInput = GardenInputMother.domainBase({
      slug: GARDEN_INPUT_SLUG
    });
    const anomaly = AnomalyScenarios.domainBase({ slug: ANOMALY_SLUG });
    await context.container
      .resolve<GardenInputRepository>('gardenInputRepository')
      .save(gardenInput);
    await context.container
      .resolve<AnomalyRepository>('anomalyRepository')
      .save(anomaly);

    return {
      deleteIt: async (): Promise<void> => {
        gardenInput.markAsDeleted('curator');
        anomaly.markAsDeleted('curator');
        await context.container
          .resolve<GardenInputRepository>('gardenInputRepository')
          .save(gardenInput);
        await context.container
          .resolve<AnomalyRepository>('anomalyRepository')
          .save(anomaly);
      }
    };
  };

  const onBed = (
    { id: bedId, userId }: Bed,
    type: CultivationLogType,
    overrides: Partial<RecordCultivationLogEntryInput> = {}
  ): RecordCultivationLogEntryInput => {
    const input = CultivationLogEntryMother.input(
      { type, scope: 'bed' },
      { bedId, userId }
    );

    return {
      ...input,
      ...(input.plantId !== undefined && { plantId: activePlant.id }),
      ...overrides
    };
  };

  const onCrop = (
    { id: plantInstanceId, userId }: PlantInstance,
    type: CultivationLogType,
    overrides: Partial<RecordCultivationLogEntryInput> = {}
  ): RecordCultivationLogEntryInput =>
    CultivationLogEntryMother.input(
      { type, scope: 'instance' },
      { plantInstanceId, userId, ...overrides }
    );

  const onCrops = (
    { id: bedId, userId }: Bed,
    crops: readonly PlantInstance[],
    type: CultivationLogType,
    overrides: Partial<RecordCultivationLogEntryInput> = {}
  ): RecordCultivationLogEntryInput =>
    CultivationLogEntryMother.input(
      { type, scope: 'crops' },
      {
        bedId,
        userId,
        plantInstanceIds: crops.map(({ id }) => id),
        ...overrides
      }
    );

  it.each(CultivationLogEntryMother.REPORTABLE_KINDS)(
    'records a $type with scope $scope and reads back every field',
    async ({ type, scope }) => {
      await storedCatalog();
      const bed = await storedBed();
      const fromBedId = randomBedId();
      const crop = await storedCrop(
        PlantInstanceMother.withTransplants([fromBedId, bed.id], [TODAY], {
          userId: bed.userId
        })
      );
      const given =
        type === 'transplant'
          ? { fromBedId, toBedId: bed.id }
          : CultivationLogEntryMother.detailsOf(type);
      const details = Object.keys(given).length > 0 && { details: given };
      const neighbour = await storedCrop(
        PlantInstanceMother.create({
          bedId: bed.id,
          userId: bed.userId,
          plantId: crop.plantId
        })
      );
      const input = {
        bed: () => onBed(bed, type, { ...details }),
        instance: () => onCrop(crop, type, { ...details }),
        crops: () => onCrops(bed, [neighbour, crop], type, { ...details })
      }[scope]();
      const workedCrops = {
        bed: [],
        instance: [crop],
        crops: [neighbour, crop]
      }[scope];

      await useCase.execute(input);

      expect(await entriesOf(bed.userId)).toEqual([
        {
          ...input,
          bedId: bed.id,
          bedName: bed.name.value,
          locationId: bed.locationId,
          cropsSnapshot: workedCrops.map(({ id, plantId }) => ({
            plantInstanceId: id,
            plantId
          })),
          recordedAt: NOW
        }
      ]);
      const [document = {}] = await documents();
      expect(Object.hasOwn(document, 'plantInstanceId')).toBe(
        scope === 'instance'
      );
      expect(Object.hasOwn(document, 'plantInstanceIds')).toBe(
        scope === 'crops'
      );
    }
  );

  it('stores nothing for a refused entry', async () => {
    const bed = await storedBed();

    await rejectedArgumentErrorsOf(
      useCase.execute(onBed(bed, 'watering', { details: { amountLiters: 0 } }))
    );
    await rejectedArgumentErrorsOf(useCase.execute(onBed(bed, 'treatment')));

    expect(await documents()).toEqual([]);
  });

  it('stores as a UUID the location that a transplanted crop left', async () => {
    const origin = await storedBed();
    const destination = await storedBed({ userId: origin.userId });
    const crop = await storedCrop(
      PlantInstanceMother.withTransplants(
        [origin.id, destination.id],
        [TODAY],
        {
          userId: origin.userId
        }
      )
    );

    const { id } = await useCase.execute(
      onCrop(crop, 'transplant', {
        details: { fromBedId: origin.id, toBedId: destination.id }
      })
    );

    const [document] = await documents();
    expect(document).toMatchObject({
      _id: toMongoId(id),
      recordedBy: CultivationLogEntryMother.AUTHOR,
      originLocationId: toMongoId(origin.locationId ?? '')
    });
  });

  describe('a set of crops', () => {
    it('of 1000 is stored whole, announced once and read back equal', async () => {
      const bed = await storedBed();
      const crops = Array.from({ length: 1000 }, () =>
        PlantInstanceMother.create({ bedId: bed.id, userId: bed.userId })
      );
      await context.container
        .resolve<PlantInstanceRepository>('plantInstanceRepository')
        .saveMany(crops);

      const entry = await useCase.execute(onCrops(bed, crops, 'watering'));

      expect(entry.namedCropIds).toEqual(crops.map(({ id }) => id));
      const [stored, ...others] = await entriesOf(bed.userId);
      expect(others).toEqual([]);
      expect(stored?.plantInstanceIds).toEqual(entry.namedCropIds);
      expect(stored?.cropsSnapshot).toEqual(entry.cropsSnapshot);
      expect(await stagedEvents()).toHaveLength(1);
    });

    it('with a misplaced crop stores and announces nothing', async () => {
      const bed = await storedBed();
      const crops = [
        await storedCrop(
          PlantInstanceMother.create({ bedId: bed.id, userId: bed.userId })
        ),
        await storedCrop(PlantInstanceMother.create({ userId: bed.userId }))
      ];

      const errors = await rejectedArgumentErrorsOf(
        useCase.execute(onCrops(bed, crops, 'watering'))
      );

      expect(Object.keys(errors)).toEqual(['plantInstanceIds.1']);
      expect(await documents()).toEqual([]);
      expect(await stagedEvents()).toEqual([]);
    });
  });

  describe('the species of a bed entry', () => {
    it('stores a harvest of 2000 grams with the active plant it names and reads it back', async () => {
      const bed = await storedBed();
      const input = onBed(bed, 'harvest', { details: { yieldGrams: 2000 } });

      await useCase.execute(input);

      expect(await entriesOf(bed.userId)).toEqual([
        {
          ...input,
          bedName: bed.name.value,
          locationId: bed.locationId,
          cropsSnapshot: [],
          plantId: activePlant.id,
          recordedAt: NOW
        }
      ]);
    });

    it.each([
      [
        'a retired plant',
        async (): Promise<string> =>
          (await storedPlant(PlantFactory.create({ deletedAt: NOW }))).id
      ],
      [
        'a plant the catalog never held',
        (): Promise<string> => Promise.resolve(randomPlantId())
      ]
    ])(
      'refuses a harvest that names %s and stores nothing',
      async (_label, plantOf) => {
        const bed = await storedBed();

        const errors = await rejectedArgumentErrorsOf(
          useCase.execute(onBed(bed, 'harvest', { plantId: await plantOf() }))
        );

        expect(Object.keys(errors)).toEqual(['plantId']);
        expect(await documents()).toEqual([]);
      }
    );

    it('stores a harvest of a plant that has no crop in the bed', async () => {
      const bed = await storedBed();
      await storedCrop(
        PlantInstanceMother.create({ bedId: bed.id, userId: bed.userId })
      );

      const entry = await useCase.execute(onBed(bed, 'harvest'));

      expect(entry.plantId).toBe(activePlant.id);
      expect(await documents()).toHaveLength(1);
    });

    it('stores a pruning with a plant and one without, and leaves no field for the missing plant', async () => {
      const bed = await storedBed();
      const named = onBed(bed, 'pruning', { plantId: activePlant.id });
      const { plantId: _plant, ...unnamed } = onBed(bed, 'pruning', {
        date: '2026-12-09'
      });

      await useCase.execute(named);
      await useCase.execute(unnamed);

      expect(await entriesOf(bed.userId)).toEqual([
        {
          ...unnamed,
          bedName: bed.name.value,
          locationId: bed.locationId,
          cropsSnapshot: [],
          recordedAt: NOW
        },
        {
          ...named,
          bedName: bed.name.value,
          locationId: bed.locationId,
          cropsSnapshot: [],
          recordedAt: NOW
        }
      ]);
      const rawUnnamed = await context.db
        .collection<MongoCultivationLogEntryDocument>('cultivation_log_entries')
        .findOne({ _id: toMongoId(unnamed.id) });
      expect(rawUnnamed).not.toBeNull();
      expect(rawUnnamed).not.toHaveProperty('plantId');
    });
  });

  describe('work of an editor', () => {
    it('is stored and announced for the owner, and names the editor', async () => {
      const garden = await storedSharedGarden(context);
      const bed = await storedBed({
        userId: createUserId(garden.ownerId),
        locationId: garden.sharedId
      });

      const { id } = await useCase.execute({
        ...onBed(bed, 'watering'),
        userId: garden.editorId,
        recordedBy: 'garden-editor'
      });

      expect(await entriesOf(garden.ownerId)).toMatchObject([
        { id, recordedBy: 'garden-editor', locationId: garden.sharedId }
      ]);
      expect(await stagedEvents()).toMatchObject([
        { payload: { ownerId: garden.ownerId } }
      ]);
      expect(JSON.stringify(await stagedEvents())).not.toContain(
        'garden-editor'
      );
    });

    it('stores and announces nothing in a location that is not shared', async () => {
      const garden = await storedSharedGarden(context);
      const bed = await storedBed({
        userId: createUserId(garden.ownerId),
        locationId: garden.unsharedId
      });

      await expect(
        useCase.execute({ ...onBed(bed, 'watering'), userId: garden.editorId })
      ).rejects.toBeInstanceOf(DomainNotFoundException);

      expect(await documents()).toEqual([]);
      expect(await stagedEvents()).toEqual([]);
    });
  });

  describe('announcing the entry', () => {
    it('stages one event per stored entry', async () => {
      const bed = await storedBed();

      const entries = [
        await useCase.execute(onBed(bed, 'watering')),
        await useCase.execute(onBed(bed, 'watering'))
      ];

      const staged = await stagedEvents();
      expect(staged).toHaveLength(entries.length);
      expect(staged).toEqual(
        expect.arrayContaining(
          entries.map(({ id }): unknown =>
            expect.objectContaining({
              eventName: 'cultivation-log-entry.recorded',
              aggregateId: id,
              occurredAt: NOW,
              payload: {
                cultivationLogEntryId: id,
                ownerId: bed.userId,
                bedId: bed.id,
                type: 'watering',
                date: TODAY
              }
            })
          )
        )
      );
    });

    it('stages nothing for an id in use or a refused entry', async () => {
      const bed = await storedBed();
      const first = await useCase.execute(onBed(bed, 'watering'));

      await expect(
        useCase.execute(onBed(bed, 'watering', { id: first.id }))
      ).rejects.toBeInstanceOf(DomainConflictException);
      await rejectedArgumentErrorsOf(
        useCase.execute(onBed(bed, 'pruning', { plantId: randomPlantId() }))
      );

      expect(await stagedEvents()).toHaveLength(1);
      expect(await documents()).toHaveLength(1);
    });

    it('stores no entry when its event cannot be staged', async () => {
      const bed = await storedBed();
      jest
        .spyOn(
          context.container.resolve<OutboxRepository>('outboxRepository'),
          'stage'
        )
        .mockRejectedValue(new ForcedFailure());

      await expect(
        useCase.execute(onBed(bed, 'watering'))
      ).rejects.toBeInstanceOf(ForcedFailure);

      expect(await documents()).toEqual([]);
      expect(await stagedEvents()).toEqual([]);
    });
  });

  describe('the bed of a crop entry', () => {
    const bedA = randomBedId();
    const bedB = randomBedId();
    const bedC = randomBedId();

    it('is the one the crop was in on that day', async () => {
      const crop = await storedCrop(
        PlantInstanceMother.withTransplants([bedA, bedB], ['2026-05-10'])
      );

      const before = await useCase.execute(
        onCrop(crop, 'watering', { date: '2026-05-05' })
      );
      const moved = await useCase.execute(
        onCrop(crop, 'transplant', {
          date: '2026-05-10',
          details: { fromBedId: bedA, toBedId: bedB }
        })
      );

      expect(before.bedId).toBe(bedA);
      expect(moved.bedId).toBe(bedB);
    });

    it('is the destination of the move itself when two moves share a day', async () => {
      const crop = await storedCrop(
        PlantInstanceMother.withTransplants(
          [bedA, bedB, bedC],
          ['2026-05-10', '2026-05-10']
        )
      );

      const firstMove = await useCase.execute(
        onCrop(crop, 'transplant', {
          date: '2026-05-10',
          details: { fromBedId: bedA, toBedId: bedB }
        })
      );

      expect(firstMove.bedId).toBe(bedB);
    });

    it('is found up to the day the crop was harvested and not after', async () => {
      const crop = await storedCrop(
        PlantInstanceMother.removedWith(CropEndReason.HARVESTED, '2026-07-20', {
          bedId: bedA
        })
      );

      await useCase.execute(onCrop(crop, 'harvest', { date: '2026-07-20' }));
      const errors = await rejectedArgumentErrorsOf(
        useCase.execute(onCrop(crop, 'harvest', { date: '2026-07-21' }))
      );

      expect(Object.keys(errors)).toEqual(['date']);
      expect(await entriesOf(crop.userId)).toMatchObject([
        { date: '2026-07-20', bedId: bedA }
      ]);
    });

    it('is kept for a removed crop whose bed was deleted', async () => {
      const bed = await storedBed();
      const crop = await storedCrop(
        PlantInstanceMother.removedWith(CropEndReason.DEAD, '2026-07-20', {
          bedId: bed.id,
          userId: bed.userId
        })
      );
      bed.markAsDeleted('gardener');
      await context.container.resolve<BedRepository>('bedRepository').save(bed);

      const entry = await useCase.execute(
        onCrop(crop, 'pruning', { date: '2026-06-01' })
      );

      expect(entry.bedId).toBe(bed.id);
    });
  });

  describe('catalog items', () => {
    it('refuses a garden input and an anomaly deleted from the catalog', async () => {
      const bed = await storedBed();
      const catalog = await storedCatalog();
      await catalog.deleteIt();

      const product = await rejectedArgumentErrorsOf(
        useCase.execute(onBed(bed, 'fertilization'))
      );
      const anomaly = await rejectedArgumentErrorsOf(
        useCase.execute(onBed(bed, 'recovery'))
      );

      expect(Object.keys(product)).toEqual(['details.product.gardenInputSlug']);
      expect(Object.keys(anomaly)).toEqual(['details.anomalySlug']);
    });

    it('stores a fertilization with a product of the gardener', async () => {
      const bed = await storedBed();
      const details = CultivationLogEntryMother.detailsOf(
        'fertilization',
        'minimum'
      );

      await useCase.execute(onBed(bed, 'fertilization', { details }));

      expect(await entriesOf(bed.userId)).toMatchObject([{ details }]);
    });

    it('keeps an entry unchanged after the items it names are deleted', async () => {
      const bed = await storedBed();
      const catalog = await storedCatalog();
      await useCase.execute(onBed(bed, 'treatment'));
      const before = await documents();

      await catalog.deleteIt();

      expect(before).toHaveLength(1);
      expect(await documents()).toEqual(before);
    });
  });
});
