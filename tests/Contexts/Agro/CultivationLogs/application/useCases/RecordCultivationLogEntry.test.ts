import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import { RecordCultivationLogEntry } from '../../../../../../src/Contexts/Agro/CultivationLogs/application/useCases/index.js';
import type { RecordCultivationLogEntryInput } from '../../../../../../src/Contexts/Agro/CultivationLogs/application/useCases/interfaces/RecordCultivationLogEntryInput.js';
import type { CultivationLogType } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/types/index.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import { CropEndReason } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import {
  DomainConflictException,
  DomainNotFoundException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { rejectedArgumentErrorsOf } from '../../../../shared/fixtures/invalidArgumentErrorsOf.js';
import { AnomalyRepositoryMock } from '../../../Anomalies/__mocks__/AnomalyRepositoryMock.js';
import { AnomalyScenarios } from '../../../Anomalies/domain/mothers/AnomalyScenarios.js';
import { BedRepositoryMock } from '../../../Beds/__mocks__/BedRepositoryMock.js';
import { BedFactory } from '../../../Beds/domain/mothers/BedFactory.js';
import { GardenInputRepositoryMock } from '../../../GardenInputs/__mocks__/GardenInputRepositoryMock.js';
import { GardenInputMother } from '../../../GardenInputs/domain/mothers/GardenInputMother.js';
import { PlantInstanceRepositoryMock } from '../../../PlantInstances/__mocks__/PlantInstanceRepositoryMock.js';
import { PlantInstanceMother } from '../../../PlantInstances/domain/mothers/PlantInstanceMother.js';
import { CultivationLogEntryRepositoryMock } from '../../__mocks__/CultivationLogEntryRepositoryMock.js';
import { CultivationLogEntryMother } from '../../domain/mothers/CultivationLogEntryMother.js';

const NOW = new Date('2026-12-10T18:20:00.000Z');
const GARDEN_INPUT_FIELD = 'details.product.gardenInputSlug';
const ANOMALY_FIELD = 'details.anomalySlug';

describe('RecordCultivationLogEntry', () => {
  let cultivationLogEntryRepository: CultivationLogEntryRepositoryMock;
  let bedRepository: BedRepositoryMock;
  let plantInstanceRepository: PlantInstanceRepositoryMock;
  let gardenInputRepository: GardenInputRepositoryMock;
  let anomalyRepository: AnomalyRepositoryMock;
  let useCase: RecordCultivationLogEntry;

  beforeEach(() => {
    cultivationLogEntryRepository = new CultivationLogEntryRepositoryMock();
    bedRepository = new BedRepositoryMock();
    plantInstanceRepository = new PlantInstanceRepositoryMock();
    gardenInputRepository = new GardenInputRepositoryMock();
    anomalyRepository = new AnomalyRepositoryMock();
    useCase = new RecordCultivationLogEntry({
      cultivationLogEntryRepository,
      bedRepository,
      plantInstanceRepository,
      gardenInputRepository,
      anomalyRepository,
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
  ): RecordCultivationLogEntryInput =>
    CultivationLogEntryMother.input(
      { type, scope: 'bed' },
      { bedId, userId, ...overrides }
    );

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
  };

  const expectNothingRead = (): void => {
    bedRepository.assertReadCalledTimes('findOwnedActiveById', 0);
    expect(plantInstanceRepository.ownedByIdQueries).toEqual([]);
    gardenInputRepository.assertFindActiveBySlugNotCalled();
    anomalyRepository.assertFindActiveBySlugNotCalled();
  };

  describe('for a bed', () => {
    it('stores and returns a watering of 10 litres', async () => {
      const input = onBed(ownedBed());

      const entry = await useCase.execute(input);

      expect(entry.toPrimitives()).toEqual({ ...input, recordedAt: NOW });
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
        recordedAt: NOW
      });
      expect(
        plantInstanceRepository.getStored(crop.id)?.toPrimitives()
      ).toEqual(before);
      expect(plantInstanceRepository.saveCalls).toEqual([]);
      bedRepository.assertSaveNotCalled();
      bedRepository.assertUpdateNotCalled();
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
});
