import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import { RecordCultivationLogEntry } from '../../../../../../src/Contexts/Agro/CultivationLogs/application/useCases/index.js';
import type { RecordCultivationLogEntryInput } from '../../../../../../src/Contexts/Agro/CultivationLogs/application/useCases/interfaces/RecordCultivationLogEntryInput.js';
import type { CultivationLogType } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/types/index.js';
import { CultivationLogEntryRecorded } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/events/index.js';
import type { Location } from '../../../../../../src/Contexts/Agro/Locations/domain/entities/Location.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import { CropEndReason } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import type { Plant } from '../../../../../../src/Contexts/Agro/Plants/domain/entities/Plant.js';
import { randomPlantId } from '../../../../../../src/Contexts/Agro/Plants/domain/PlantId.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import type { EventBus } from '../../../../../../src/Contexts/shared/application/eventBus/index.js';
import {
  DomainConflictException,
  DomainException,
  DomainNotFoundException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import type { DomainEvent } from '../../../../../../src/Contexts/shared/domain/events/index.js';
import { UnitOfWorkMock } from '../../../../shared/__mocks__/UnitOfWorkMock.js';
import { rejectedArgumentErrorsOf } from '../../../../shared/fixtures/invalidArgumentErrorsOf.js';
import { AnomalyRepositoryMock } from '../../../Anomalies/__mocks__/AnomalyRepositoryMock.js';
import { AnomalyScenarios } from '../../../Anomalies/domain/mothers/AnomalyScenarios.js';
import { BedRepositoryMock } from '../../../Beds/__mocks__/BedRepositoryMock.js';
import { BedFactory } from '../../../Beds/domain/mothers/BedFactory.js';
import { GardenInputRepositoryMock } from '../../../GardenInputs/__mocks__/GardenInputRepositoryMock.js';
import { GardenInputMother } from '../../../GardenInputs/domain/mothers/GardenInputMother.js';
import { LocationRepositoryMock } from '../../../Locations/__mocks__/LocationRepositoryMock.js';
import { LocationFactory } from '../../../Locations/domain/mothers/LocationFactory.js';
import { gardenAccessOver } from '../../../LocationSharing/fixtures/gardenAccess.js';
import { SharedGarden } from '../../../LocationSharing/fixtures/SharedGarden.js';
import { PlantInstanceRepositoryMock } from '../../../PlantInstances/__mocks__/PlantInstanceRepositoryMock.js';
import { PlantInstanceMother } from '../../../PlantInstances/domain/mothers/PlantInstanceMother.js';
import { PlantRepositoryMock } from '../../../Plants/__mocks__/PlantRepositoryMock.js';
import { PlantFactory } from '../../../Plants/domain/mothers/PlantFactory.js';
import { CultivationLogEntryRepositoryMock } from '../../__mocks__/CultivationLogEntryRepositoryMock.js';
import { CultivationLogEntryMother } from '../../domain/mothers/CultivationLogEntryMother.js';

const NOW = new Date('2026-12-10T18:20:00.000Z');
const GARDEN_INPUT_FIELD = 'details.product.gardenInputSlug';
const ANOMALY_FIELD = 'details.anomalySlug';

describe('RecordCultivationLogEntry', () => {
  let cultivationLogEntryRepository: CultivationLogEntryRepositoryMock;
  let bedRepository: BedRepositoryMock;
  let locationRepository: LocationRepositoryMock;
  let plantInstanceRepository: PlantInstanceRepositoryMock;
  let plantRepository: PlantRepositoryMock;
  let activePlant: Plant;
  let gardenInputRepository: GardenInputRepositoryMock;
  let anomalyRepository: AnomalyRepositoryMock;
  let publish: jest.Mock<Promise<void>, [DomainEvent[]]>;
  let eventBus: EventBus;
  let unitOfWork: UnitOfWorkMock;
  let useCase: RecordCultivationLogEntry;

  beforeEach(() => {
    cultivationLogEntryRepository = new CultivationLogEntryRepositoryMock();
    bedRepository = new BedRepositoryMock();
    locationRepository = new LocationRepositoryMock();
    plantInstanceRepository = new PlantInstanceRepositoryMock();
    plantRepository = new PlantRepositoryMock();
    activePlant = PlantFactory.create();
    plantRepository.addToStorage(activePlant);
    gardenInputRepository = new GardenInputRepositoryMock();
    anomalyRepository = new AnomalyRepositoryMock();
    publish = jest.fn<Promise<void>, [DomainEvent[]]>().mockResolvedValue();
    eventBus = { publish, subscribe: jest.fn() };
    unitOfWork = new UnitOfWorkMock();
    useCase = new RecordCultivationLogEntry({
      cultivationLogEntryRepository,
      bedRepository,
      locationRepository,
      gardenAccess: gardenAccessOver({
        bedRepository,
        locationRepository,
        plantInstanceRepository
      }),
      plantRepository,
      gardenInputRepository,
      anomalyRepository,
      eventBus,
      unitOfWork,
      clock: () => NOW
    });
  });

  const ownedBed = (): Bed => {
    const bed = BedFactory.create();
    bedRepository.addToStorage(bed);
    return bed;
  };

  const foreignBed = (): Bed => BedFactory.create({ id: ownedBed().id });

  const ownedCrop = (crop = PlantInstanceMother.create()): PlantInstance => {
    plantInstanceRepository.addToStorage(crop);
    return crop;
  };

  const onBed = (
    { id: bedId, userId }: Pick<Bed, 'id' | 'userId'>,
    type: CultivationLogType = 'watering',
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
    { id: plantInstanceId, userId }: Pick<PlantInstance, 'id' | 'userId'>,
    type: CultivationLogType = 'watering',
    overrides: Partial<RecordCultivationLogEntryInput> = {}
  ): RecordCultivationLogEntryInput =>
    CultivationLogEntryMother.input(
      { type, scope: 'instance' },
      { plantInstanceId, userId, ...overrides }
    );

  const catalogHolds = (...slugs: ('gardenInput' | 'anomaly')[]): void => {
    if (slugs.includes('gardenInput')) {
      gardenInputRepository.addToStorage(
        GardenInputMother.domainBase({
          slug: CultivationLogEntryMother.GARDEN_INPUT_SLUG
        })
      );
    }
    if (slugs.includes('anomaly')) {
      anomalyRepository.addToStorage(
        AnomalyScenarios.domainBase({
          slug: CultivationLogEntryMother.ANOMALY_SLUG
        })
      );
    }
  };

  const expectNothingStored = (): void => {
    expect(cultivationLogEntryRepository.stored()).toEqual([]);
    expect(publish).not.toHaveBeenCalled();
  };

  const expectNothingRead = (): void => {
    bedRepository.assertReadCalledTimes('findOwnedActiveById', 0);
    expect(plantInstanceRepository.ownedByIdQueries).toEqual([]);
    gardenInputRepository.assertFindActiveBySlugNotCalled();
    anomalyRepository.assertFindActiveBySlugNotCalled();
  };

  it('names in the entry who recorded it, and not in its event', async () => {
    const entry = await useCase.execute(
      onBed(ownedBed(), 'watering', { recordedBy: 'garden-editor' })
    );

    expect(entry.recordedBy).toBe('garden-editor');
    expect(JSON.stringify(publish.mock.calls)).not.toContain('garden-editor');
  });

  describe('announcing the entry', () => {
    it('stores the entry and publishes its one event inside the same unit', async () => {
      const write = unitOfWork.trace(
        'store',
        cultivationLogEntryRepository.create.bind(cultivationLogEntryRepository)
      );
      jest
        .spyOn(cultivationLogEntryRepository, 'create')
        .mockImplementation(write);
      publish.mockImplementation(
        unitOfWork.trace('publish', (): Promise<void> => Promise.resolve())
      );

      const entry = await useCase.execute(onBed(ownedBed()));

      expect(unitOfWork.runCount).toBe(1);
      expect(unitOfWork.tracedCalls).toEqual([
        { name: 'store', insideUnit: true, unit: 1 },
        { name: 'publish', insideUnit: true, unit: 1 }
      ]);
      expect(publish.mock.calls).toEqual([
        [
          [
            expect.objectContaining({
              eventName: 'cultivation-log-entry.recorded',
              aggregateId: entry.id,
              occurredAt: NOW
            })
          ]
        ]
      ]);
      expect(entry.pullDomainEvents()).toEqual([]);
    });

    it('publishes the event again when the unit of work runs its work twice', async () => {
      jest.spyOn(unitOfWork, 'run').mockImplementation(async (work) => {
        await work();
        return work();
      });
      jest
        .spyOn(cultivationLogEntryRepository, 'create')
        .mockResolvedValue(undefined);

      await useCase.execute(onBed(ownedBed()));

      expect(publish.mock.calls.map(([events]) => events)).toEqual([
        [expect.any(CultivationLogEntryRecorded)],
        [expect.any(CultivationLogEntryRecorded)]
      ]);
    });
  });

  describe('for a bed', () => {
    it('stores and returns a watering of 10 litres', async () => {
      const bed = ownedBed();
      const input = onBed(bed);

      const entry = await useCase.execute(input);

      expect(entry.toPrimitives()).toEqual({
        ...input,
        bedName: bed.name.value,
        locationId: bed.locationId,
        locationName: null,
        originBedName: null,
        cropsSnapshot: [],
        recordedAt: NOW
      });
      expect(cultivationLogEntryRepository.stored()).toEqual([entry]);
    });

    it('holds no details for a watering without litres', async () => {
      const entry = await useCase.execute(
        onBed(ownedBed(), 'watering', { details: undefined })
      );

      expect(entry.toPrimitives()).not.toHaveProperty('details');
    });

    it.each([
      ['of another gardener', (): Bed => foreignBed()],
      ['that does not exist', (): Bed => BedFactory.create()],
      [
        'that was deleted',
        (): Bed => {
          const bed = BedFactory.create({ deleted: true, deletedAt: NOW });
          bedRepository.addToStorage(bed);
          return bed;
        }
      ]
    ])('refuses a bed %s as not found', async (_label, bedOf) => {
      await expect(useCase.execute(onBed(bedOf()))).rejects.toBeInstanceOf(
        DomainNotFoundException
      );
      expectNothingStored();
    });

    it('refuses to name a crop too', async () => {
      const errors = await rejectedArgumentErrorsOf(
        useCase.execute(
          onBed(ownedBed(), 'watering', { plantInstanceId: ownedCrop().id })
        )
      );

      expect(Object.keys(errors)).toEqual(['plantInstanceId']);
      expectNothingStored();
    });

    it('refuses an invalid entry before it looks for its bed', async () => {
      const errors = await rejectedArgumentErrorsOf(
        useCase.execute(onBed(BedFactory.create(), 'treatment', { notes: ' ' }))
      );

      expect(Object.keys(errors)).toEqual(['notes']);
      expectNothingRead();
    });

    it('refuses an id in use and keeps the first entry', async () => {
      const bed = ownedBed();
      const first = await useCase.execute(onBed(bed));

      await expect(
        useCase.execute(onBed(bed, 'pruning', { id: first.id }))
      ).rejects.toBeInstanceOf(DomainConflictException);
      expect(cultivationLogEntryRepository.stored()).toEqual([first]);
      expect(publish).toHaveBeenCalledTimes(1);
    });

    it('stores two identical waterings of one day', async () => {
      const bed = ownedBed();

      await useCase.execute(onBed(bed));
      await useCase.execute(onBed(bed));

      expect(cultivationLogEntryRepository.stored()).toHaveLength(2);
    });
  });

  describe('for a crop', () => {
    it('stores the crop and the bed it was in, and leaves the crop as it was', async () => {
      const crop = ownedCrop();
      const before = crop.toPrimitives();
      const input = onCrop(crop, 'harvest');

      const entry = await useCase.execute(input);

      expect(entry.toPrimitives()).toEqual({
        ...input,
        bedId: crop.bedId,
        bedName: null,
        locationId: null,
        locationName: null,
        originBedName: null,
        cropsSnapshot: [
          {
            plantInstanceId: crop.id,
            plantId: crop.plantId
          }
        ],
        recordedAt: NOW
      });
      expect(
        plantInstanceRepository.getStored(crop.id)?.toPrimitives()
      ).toEqual(before);
      expect(plantInstanceRepository.saveCalls).toEqual([]);
      bedRepository.assertSaveNotCalled();
      bedRepository.assertUpdateNotCalled();
    });

    it('captures bed name, location and crop species in the snapshot when recording on a crop', async () => {
      const bed = ownedBed();
      const location = LocationFactory.domainBase({ userId: bed.userId });
      locationRepository.addToStorage(location);
      const bedWithLocation = BedFactory.create({
        id: bed.id,
        userId: bed.userId,
        name: bed.name,
        locationId: location.id
      });
      bedRepository.addToStorage(bedWithLocation);
      const crop = ownedCrop(
        PlantInstanceMother.create({ bedId: bed.id, userId: bed.userId })
      );
      const input = onCrop(crop, 'pruning');

      const entry = await useCase.execute(input);

      expect(entry.bedName).toBe(bed.name.value);
      expect(entry.locationId).toBe(location.id);
      expect(entry.locationName).toBe(location.name);
      expect(entry.cropsSnapshot).toEqual([
        {
          plantInstanceId: crop.id,
          plantId: crop.plantId
        }
      ]);
    });

    it('resolves historical bedName even when the bed was soft-deleted', async () => {
      const bed = BedFactory.create({ deleted: true, deletedAt: NOW });
      bedRepository.addToStorage(bed);
      const crop = ownedCrop(
        PlantInstanceMother.create({ bedId: bed.id, userId: bed.userId })
      );
      const input = onCrop(crop, 'watering');

      const entry = await useCase.execute(input);

      expect(entry.bedName).toBe(bed.name.value);
    });

    it('resolves originBedName when recording a transplant on a crop', async () => {
      const destinationBed = ownedBed();
      const originBed = BedFactory.create({ userId: destinationBed.userId });
      bedRepository.addToStorage(originBed);
      const moveDate = '2026-11-01';
      const crop = ownedCrop(
        PlantInstanceMother.withTransplants(
          [originBed.id, destinationBed.id],
          [moveDate],
          { userId: destinationBed.userId }
        )
      );
      const input = onCrop(crop, 'transplant', {
        date: moveDate,
        details: { fromBedId: originBed.id, toBedId: destinationBed.id }
      });

      const entry = await useCase.execute(input);

      expect(entry.originBedName).toBe(originBed.name.value);
      expect(entry.bedName).toBe(destinationBed.name.value);
    });

    describe('where a transplanted crop came from', () => {
      const MOVE_DAY = '2026-11-01';

      const transplantBetween = (from: Bed, to: Bed) => {
        const crop = ownedCrop(
          PlantInstanceMother.withTransplants([from.id, to.id], [MOVE_DAY], {
            userId: to.userId
          })
        );

        return useCase.execute(
          onCrop(crop, 'transplant', {
            date: MOVE_DAY,
            details: { fromBedId: from.id, toBedId: to.id }
          })
        );
      };

      const bedIn = (location: Location | null, userId: Bed['userId']): Bed => {
        const bed = BedFactory.create({
          userId,
          locationId: location?.id ?? null
        });
        bedRepository.addToStorage(bed);
        return bed;
      };

      const storedLocation = (
        userId: Bed['userId'],
        name: string
      ): Location => {
        const location = LocationFactory.domainBase({ userId, name });
        locationRepository.addToStorage(location);
        return location;
      };

      it('keeps the location of the origin bed apart from the destination', async () => {
        const userId = randomUserId();
        const origin = storedLocation(userId, 'Huerta');
        const destination = storedLocation(userId, 'Privada');

        const entry = await transplantBetween(
          bedIn(origin, userId),
          bedIn(destination, userId)
        );

        expect(entry.toPrimitives()).toMatchObject({
          locationId: destination.id,
          locationName: 'Privada',
          originLocationId: origin.id,
          originLocationName: 'Huerta'
        });
      });

      it('keeps the location of the origin bed also when both beds share it', async () => {
        const userId = randomUserId();
        const location = storedLocation(userId, 'Huerta');

        const entry = await transplantBetween(
          bedIn(location, userId),
          bedIn(location, userId)
        );

        expect(entry.toPrimitives()).toMatchObject({
          locationId: location.id,
          originLocationId: location.id,
          originLocationName: 'Huerta'
        });
      });

      it('holds no origin location when the origin bed had none', async () => {
        const userId = randomUserId();

        const primitives = (
          await transplantBetween(
            bedIn(null, userId),
            bedIn(storedLocation(userId, 'Huerta'), userId)
          )
        ).toPrimitives();

        expect(primitives).not.toHaveProperty('originLocationId');
        expect(primitives).not.toHaveProperty('originLocationName');
      });
    });

    it('accepts a removed crop on the last day of its stay', async () => {
      const crop = ownedCrop(
        PlantInstanceMother.removedWith(CropEndReason.HARVESTED)
      );

      const entry = await useCase.execute(
        onCrop(crop, 'harvest', { date: PlantInstanceMother.DEFAULT_ENDED_AT })
      );

      expect(entry.bedId).toBe(crop.bedId);
    });

    it('refuses a crop of another gardener and a missing one as not found', async () => {
      const foreign = PlantInstanceMother.create({ id: ownedCrop().id });

      for (const crop of [foreign, PlantInstanceMother.create()]) {
        await expect(useCase.execute(onCrop(crop))).rejects.toBeInstanceOf(
          DomainNotFoundException
        );
      }
      expectNothingStored();
    });

    it.each([
      ['without a crop', { plantInstanceId: undefined }, 'plantInstanceId'],
      ['that gives a bed', { bedId: randomBedId() }, 'bedId']
    ])(
      'refuses an entry %s before anything is read',
      async (_label, overrides, field) => {
        const errors = await rejectedArgumentErrorsOf(
          useCase.execute(onCrop(ownedCrop(), 'watering', overrides))
        );

        expect(Object.keys(errors)).toEqual([field]);
        expectNothingRead();
        expectNothingStored();
      }
    );

    it('refuses a day the crop was in no bed before it reads the catalog', async () => {
      const errors = await rejectedArgumentErrorsOf(
        useCase.execute(
          onCrop(ownedCrop(), 'treatment', { date: '2026-02-01' })
        )
      );

      expect(Object.keys(errors)).toEqual(['date']);
      gardenInputRepository.assertFindActiveBySlugNotCalled();
      anomalyRepository.assertFindActiveBySlugNotCalled();
      expectNothingStored();
    });
  });

  describe('for a set of crops', () => {
    const THREE_DAYS_AGO = '2026-12-07';
    const YESTERDAY = '2026-12-09';
    const YESTERDAY_EVENING = new Date('2026-12-09T19:00:00.000Z');
    const TYPES = CultivationLogEntryMother.REPORTABLE_KINDS.filter(
      ({ scope }) => scope === 'crops'
    ).map(({ type }) => type);

    let garden: SharedGarden;
    let bed: Bed;

    beforeEach(() => {
      garden = new SharedGarden();
      bed = garden.addBed(garden.shared);
      useCase = new RecordCultivationLogEntry({
        cultivationLogEntryRepository,
        bedRepository: garden.bedRepository,
        locationRepository: garden.locationRepository,
        gardenAccess: garden.gardenAccess,
        plantRepository,
        gardenInputRepository,
        anomalyRepository,
        eventBus,
        unitOfWork,
        clock: () => NOW
      });
    });

    const onCrops = (
      crops: readonly PlantInstance[],
      type: CultivationLogType = 'watering',
      overrides: Partial<RecordCultivationLogEntryInput> = {}
    ): RecordCultivationLogEntryInput =>
      CultivationLogEntryMother.input(
        { type, scope: 'crops' },
        {
          userId: garden.owner.id,
          bedId: bed.id,
          plantInstanceIds: crops.map(({ id }) => id),
          ...overrides
        }
      );

    const tomatoes = (count: number, bedOf: Bed = bed): PlantInstance[] =>
      Array.from({ length: count }, () =>
        garden.addCrop(bedOf, { plantId: activePlant.id })
      );

    const refusedKeysOf = async (
      input: RecordCultivationLogEntryInput
    ): Promise<string[]> => {
      const refusal: unknown = await useCase.execute(input).then(
        () => undefined,
        (error: unknown) => error
      );
      expect(refusal).toBeInstanceOf(DomainException);
      expectNothingStored();

      return Object.keys((refusal as DomainException).errors ?? {});
    };

    it.each(TYPES)(
      'stores one %s with its bed, its place and the species of each crop, in the order sent',
      async (type) => {
        catalogHolds('gardenInput', 'anomaly');
        const crops = tomatoes(3).toReversed();
        const input = onCrops(crops, type);

        const entry = await useCase.execute(input);

        expect(entry.toPrimitives()).toEqual({
          ...input,
          bedName: bed.name.value,
          locationId: garden.shared.id,
          locationName: garden.shared.name,
          originBedName: null,
          cropsSnapshot: crops.map(({ id, plantId }) => ({
            plantInstanceId: id,
            plantId
          })),
          recordedAt: NOW
        });
        expect(cultivationLogEntryRepository.stored()).toEqual([entry]);
        expect(publish).toHaveBeenCalledTimes(1);
      }
    );

    it('keeps the species of each crop of a mixed set', async () => {
      const crops = [...tomatoes(1), garden.addCrop(bed)];

      const entry = await useCase.execute(onCrops(crops));

      expect(entry.cropsSnapshot.map(({ plantId }) => plantId)).toEqual(
        crops.map(({ plantId }) => plantId)
      );
    });

    it.each(['active', 'deleted'] as const)(
      'accepts past work in a bed now %s, with a crop removed since',
      async (state) => {
        bed =
          state === 'deleted'
            ? garden.addDeletedBed(garden.shared)
            : garden.addBed(garden.shared);
        const removed = garden.addCrop(bed, {
          ...PlantInstanceMother.ending(CropEndReason.HARVESTED, YESTERDAY),
          removedAt: YESTERDAY_EVENING
        });

        const entry = await useCase.execute(
          onCrops([removed, ...tomatoes(1)], 'watering', {
            date: THREE_DAYS_AGO
          })
        );

        expect(entry.bedName).toBe(bed.name.value);
      }
    );

    it('keeps no name of a bed that is no longer stored', async () => {
      const goneBedId = randomBedId();
      const crops = [
        garden.addCrop(bed, { bedId: goneBedId }),
        garden.addCrop(bed, { bedId: goneBedId })
      ];

      const entry = await useCase.execute(
        onCrops(crops, 'watering', { bedId: goneBedId })
      );

      expect(entry.bedId).toBe(goneBedId);
      expect(entry.bedName).toBeNull();
      expect(entry.locationId).toBeNull();
    });

    it('belongs to the owner and names the editor who recorded it', async () => {
      const entry = await useCase.execute(
        onCrops(tomatoes(2), 'watering', {
          userId: garden.editor.id,
          recordedBy: garden.editor.username
        })
      );

      expect(entry.userId).toBe(garden.owner.id);
      expect(entry.recordedBy).toBe(garden.editor.username);
      expect(entry.locationName).toBe(garden.shared.name);
    });

    it('names only the closed and missing crops when others are misplaced', async () => {
      const crops = [
        ...tomatoes(1, garden.addBed(garden.shared)),
        PlantInstanceMother.create(),
        ...tomatoes(1),
        ...tomatoes(1, garden.addBed(garden.unshared))
      ];

      expect(
        await refusedKeysOf(
          onCrops(crops, 'harvest', { userId: garden.editor.id })
        )
      ).toEqual(['plantInstanceIds.1', 'plantInstanceIds.3']);
    });

    it('names the crops that were not in the bed before the species of a harvest', async () => {
      const crops = [
        ...tomatoes(1),
        garden.addCrop(garden.addBed(garden.shared))
      ];

      expect(await refusedKeysOf(onCrops(crops, 'harvest'))).toEqual([
        'plantInstanceIds.1'
      ]);
    });

    it('refuses a harvest of several species before it reads the catalog', async () => {
      expect(
        await refusedKeysOf(
          onCrops([...tomatoes(1), garden.addCrop(bed)], 'harvest')
        )
      ).toEqual(['plantInstanceIds']);
      gardenInputRepository.assertFindActiveBySlugNotCalled();
    });

    it('refuses misplaced crops before a missing garden input, and this one before the anomaly', async () => {
      const misplaced = tomatoes(1, garden.addBed(garden.shared));

      expect(await refusedKeysOf(onCrops(misplaced, 'treatment'))).toEqual([
        'plantInstanceIds.0'
      ]);
      expect(await refusedKeysOf(onCrops(tomatoes(1), 'treatment'))).toEqual([
        GARDEN_INPUT_FIELD
      ]);
      catalogHolds('gardenInput');
      expect(await refusedKeysOf(onCrops(tomatoes(1), 'treatment'))).toEqual([
        ANOMALY_FIELD
      ]);
    });

    it('answers for every crop when the named bed does not exist', async () => {
      const refusal = useCase.execute(
        onCrops(tomatoes(2), 'watering', { bedId: randomBedId() })
      );

      expect(Object.keys(await rejectedArgumentErrorsOf(refusal))).toEqual([
        'plantInstanceIds.0',
        'plantInstanceIds.1'
      ]);
      expectNothingStored();
    });

    it('refuses an invalid set before anything is read', async () => {
      expect(await refusedKeysOf(onCrops([]))).toEqual(['plantInstanceIds']);
      expect(garden.plantInstanceRepository.anyOwnerQueries).toEqual([]);
    });
  });

  describe('the species of a bed entry', () => {
    const expectRefusedOnItsPlant = async (
      input: RecordCultivationLogEntryInput
    ): Promise<void> => {
      const errors = await rejectedArgumentErrorsOf(useCase.execute(input));

      expect(Object.keys(errors)).toEqual(['plantId']);
      expectNothingStored();
    };

    it.each(['harvest', 'pruning'] as const)(
      'stores a %s that names an active plant, read once from the catalog',
      async (type) => {
        const entry = await useCase.execute(
          onBed(ownedBed(), type, { plantId: activePlant.id })
        );

        expect(entry.toPrimitives().plantId).toBe(activePlant.id);
        expect(cultivationLogEntryRepository.stored()).toEqual([entry]);
        plantRepository.assertReadCalledTimes('findActiveById', 1);
        plantRepository.assertFindActiveByIdHasBeenCalledWith(activePlant.id);
      }
    );

    it.each(['harvest', 'pruning'] as const)(
      'refuses a %s that names a plant the catalog does not hold',
      async (type) => {
        await expectRefusedOnItsPlant(
          onBed(ownedBed(), type, { plantId: randomPlantId() })
        );
      }
    );

    it('refuses a harvest that names no plant before anything is read', async () => {
      await expectRefusedOnItsPlant(
        onBed(ownedBed(), 'harvest', { plantId: undefined })
      );
      expectNothingRead();
      plantRepository.assertFindActiveByIdNotCalled();
    });

    it('stores a pruning that names no plant without reading the catalog', async () => {
      const entry = await useCase.execute(
        onBed(ownedBed(), 'pruning', { plantId: undefined })
      );

      expect(entry.toPrimitives()).not.toHaveProperty('plantId');
      expect(cultivationLogEntryRepository.stored()).toEqual([entry]);
      plantRepository.assertFindActiveByIdNotCalled();
    });

    it.each(['watering', 'fertilization', 'treatment', 'recovery'] as const)(
      'refuses a %s that names a plant before anything is read',
      async (type) => {
        await expectRefusedOnItsPlant(
          onBed(ownedBed(), type, { plantId: activePlant.id })
        );
        expectNothingRead();
        plantRepository.assertFindActiveByIdNotCalled();
      }
    );

    it.each([
      ['of another gardener', (): Bed => foreignBed()],
      ['that does not exist', (): Bed => BedFactory.create()]
    ])(
      'refuses a bed %s as not found before it reads the catalog',
      async (_label, bedOf) => {
        await expect(
          useCase.execute(onBed(bedOf(), 'harvest'))
        ).rejects.toBeInstanceOf(DomainNotFoundException);
        plantRepository.assertFindActiveByIdNotCalled();
        expectNothingStored();
      }
    );

    it('refuses a harvest of a crop that names a plant', async () => {
      await expectRefusedOnItsPlant(
        onCrop(ownedCrop(), 'harvest', { plantId: activePlant.id })
      );
    });

    it('stores a harvest of a crop that names no plant', async () => {
      const entry = await useCase.execute(onCrop(ownedCrop(), 'harvest'));

      expect(entry.toPrimitives()).not.toHaveProperty('plantId');
      plantRepository.assertFindActiveByIdNotCalled();
    });
  });

  describe('catalog items', () => {
    const DELETED_GARDEN_INPUT = GardenInputMother.domainBase({
      slug: CultivationLogEntryMother.GARDEN_INPUT_SLUG,
      status: 'deleted',
      deletedAt: NOW
    });
    const DELETED_ANOMALY = AnomalyScenarios.domainDeleted({
      slug: CultivationLogEntryMother.ANOMALY_SLUG
    });

    it.each(['fertilization', 'treatment'] as const)(
      'refuses a %s with a garden input that is missing or deleted',
      async (type) => {
        catalogHolds('anomaly');
        const bed = ownedBed();

        const missing = await rejectedArgumentErrorsOf(
          useCase.execute(onBed(bed, type))
        );
        gardenInputRepository.addToStorage(DELETED_GARDEN_INPUT);
        const deleted = await rejectedArgumentErrorsOf(
          useCase.execute(onBed(bed, type))
        );

        expect(Object.keys(missing)).toEqual([GARDEN_INPUT_FIELD]);
        expect(Object.keys(deleted)).toEqual([GARDEN_INPUT_FIELD]);
        expectNothingStored();
      }
    );

    it('stores a product given by its name without reading the garden inputs', async () => {
      const details = CultivationLogEntryMother.detailsOf(
        'fertilization',
        'minimum'
      );

      const entry = await useCase.execute(
        onBed(ownedBed(), 'fertilization', { details })
      );

      expect(entry.details).toEqual(details);
      gardenInputRepository.assertFindActiveBySlugNotCalled();
    });

    it.each(['treatment', 'recovery'] as const)(
      'refuses a %s that names an anomaly missing or deleted',
      async (type) => {
        catalogHolds('gardenInput');
        const bed = ownedBed();

        const missing = await rejectedArgumentErrorsOf(
          useCase.execute(onBed(bed, type))
        );
        anomalyRepository.addToStorage(DELETED_ANOMALY);
        const deleted = await rejectedArgumentErrorsOf(
          useCase.execute(onBed(bed, type))
        );

        expect(Object.keys(missing)).toEqual([ANOMALY_FIELD]);
        expect(Object.keys(deleted)).toEqual([ANOMALY_FIELD]);
        expectNothingStored();
      }
    );

    it('blames the garden input when the anomaly is missing too', async () => {
      const errors = await rejectedArgumentErrorsOf(
        useCase.execute(onBed(ownedBed(), 'treatment'))
      );

      expect(Object.keys(errors)).toEqual([GARDEN_INPUT_FIELD]);
    });

    it('refuses a target that does not fit the category of the anomaly', async () => {
      catalogHolds('gardenInput', 'anomaly');

      const errors = await rejectedArgumentErrorsOf(
        useCase.execute(
          onBed(ownedBed(), 'treatment', {
            details: {
              ...CultivationLogEntryMother.detailsOf('treatment'),
              target: 'fungus'
            }
          })
        )
      );

      expect(Object.keys(errors)).toEqual(['details.target']);
      expectNothingStored();
    });

    it('refuses a bed of another gardener before a missing garden input', async () => {
      await expect(
        useCase.execute(onBed(foreignBed(), 'treatment'))
      ).rejects.toBeInstanceOf(DomainNotFoundException);
      gardenInputRepository.assertFindActiveBySlugNotCalled();
    });
  });

  describe('in the garden of someone else', () => {
    const MOVE_DAY = '2026-05-10';
    const BEFORE = '2026-05-05';
    const AFTER = '2026-05-15';

    let garden: SharedGarden;
    let sharedBed: Bed;
    let unsharedBed: Bed;

    beforeEach(() => {
      garden = new SharedGarden();
      sharedBed = garden.addBed(garden.shared);
      unsharedBed = garden.addBed(garden.unshared);
      useCase = new RecordCultivationLogEntry({
        cultivationLogEntryRepository,
        bedRepository: garden.bedRepository,
        locationRepository: garden.locationRepository,
        gardenAccess: garden.gardenAccess,
        plantRepository,
        gardenInputRepository,
        anomalyRepository,
        eventBus,
        unitOfWork,
        clock: () => NOW
      });
    });

    const asEditor = (
      input: RecordCultivationLogEntryInput
    ): RecordCultivationLogEntryInput => ({
      ...input,
      userId: garden.editor.id,
      recordedBy: garden.editor.username
    });

    const expectNotFound = async (
      input: RecordCultivationLogEntryInput,
      id: string
    ): Promise<void> => {
      const refusal = useCase.execute(input);

      await expect(refusal).rejects.toBeInstanceOf(DomainNotFoundException);
      await expect(refusal).rejects.toHaveProperty(
        'message',
        expect.stringContaining(id)
      );
      expectNothingStored();
      expect(publish).not.toHaveBeenCalled();
    };

    it('keeps the work of an editor on a bed for the owner, with the names of the garden', async () => {
      const entry = await useCase.execute(asEditor(onBed(sharedBed)));

      expect(entry.toPrimitives()).toMatchObject({
        userId: garden.owner.id,
        recordedBy: garden.editor.username,
        locationId: garden.shared.id,
        locationName: garden.shared.name
      });
      expect(publish.mock.calls[0]?.[0]).toMatchObject([
        { payload: { ownerId: garden.owner.id } }
      ]);
    });

    it('does not find a bed that is not shared', async () => {
      await expectNotFound(asEditor(onBed(unsharedBed)), unsharedBed.id);
    });

    it('takes work on a crop for a day in the shared location only', async () => {
      const crop = garden.addMovedCrop([unsharedBed, sharedBed], [MOVE_DAY]);

      await expectNotFound(
        asEditor(onCrop(crop, 'watering', { date: BEFORE })),
        crop.id
      );
      const entry = await useCase.execute(
        asEditor(onCrop(crop, 'watering', { date: AFTER }))
      );

      expect(entry.userId).toBe(garden.owner.id);
      expect(entry.bedId).toBe(sharedBed.id);
    });

    it('does not find a crop that has left for another location, but its owner does', async () => {
      const crop = garden.addMovedCrop([sharedBed, unsharedBed], [MOVE_DAY]);
      const past = onCrop(crop, 'watering', { date: BEFORE });

      await expectNotFound(asEditor(past), crop.id);
      const entry = await useCase.execute(past);

      expect(entry.bedId).toBe(sharedBed.id);
    });

    it('does not find the hidden bed that a transplant names', async () => {
      const crop = garden.addMovedCrop([unsharedBed, sharedBed], [MOVE_DAY]);

      await expectNotFound(
        asEditor(
          onCrop(crop, 'transplant', {
            date: MOVE_DAY,
            details: { fromBedId: unsharedBed.id, toBedId: sharedBed.id }
          })
        ),
        unsharedBed.id
      );
    });

    it('keeps the origin of a transplant between two beds of the shared location', async () => {
      const origin = garden.addBed(garden.shared);
      const crop = garden.addMovedCrop([origin, sharedBed], [MOVE_DAY]);

      const entry = await useCase.execute(
        asEditor(
          onCrop(crop, 'transplant', {
            date: MOVE_DAY,
            details: { fromBedId: origin.id, toBedId: sharedBed.id }
          })
        )
      );

      expect(entry.toPrimitives()).toMatchObject({
        originBedName: origin.name.value,
        originLocationId: garden.shared.id,
        originLocationName: garden.shared.name
      });
    });
  });
});
