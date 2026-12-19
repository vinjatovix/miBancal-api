import { randomBedId } from '../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import { cultivationLogEntryPersistenceMapper } from '../../../../../src/Contexts/Agro/CultivationLogs/mappers/cultivationLogEntryPersistenceMapper.js';
import { randomPlantInstanceId } from '../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import { randomPlantId } from '../../../../../src/Contexts/Agro/Plants/domain/PlantId.js';
import { toMongoId } from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import { random } from '../../../shared/fixtures/random.js';
import { CultivationLogEntryMother } from '../domain/mothers/CultivationLogEntryMother.js';

const mapper = cultivationLogEntryPersistenceMapper;

describe('cultivationLogEntryPersistenceMapper', () => {
  it.each(CultivationLogEntryMother.KINDS)(
    'reads back a $type with scope $scope as it was stored',
    (kind) => {
      for (const level of ['minimum', 'full'] as const) {
        const entry = CultivationLogEntryMother.of(kind, {}, level);

        expect(
          mapper.fromMongoDocument(mapper.toMongoDocument(entry)).toPrimitives()
        ).toStrictEqual(entry.toPrimitives());
      }
    }
  );

  it('stores the ids of an entry as UUID binaries', () => {
    const plantInstanceId = randomPlantInstanceId();
    const entry = CultivationLogEntryMother.forCrop({ plantInstanceId });

    expect(mapper.toMongoDocument(entry)).toMatchObject({
      _id: toMongoId(entry.id),
      userId: toMongoId(entry.userId),
      bedId: toMongoId(entry.bedId),
      plantInstanceId: toMongoId(plantInstanceId)
    });
  });

  it('reads back a bed harvest with the plant it names', () => {
    const plantId = randomPlantId();
    const entry = CultivationLogEntryMother.of(
      { type: 'harvest', scope: 'bed' },
      { plantId }
    );

    const restored = mapper.fromMongoDocument(mapper.toMongoDocument(entry));

    expect(restored.plantId).toBe(plantId);
    expect(restored.toPrimitives()).toStrictEqual(entry.toPrimitives());
  });

  it('stores the plant of a bed harvest as a UUID binary', () => {
    const plantId = randomPlantId();
    const entry = CultivationLogEntryMother.of(
      { type: 'harvest', scope: 'bed' },
      { plantId }
    );

    expect(mapper.toMongoDocument(entry).plantId).toEqual(toMongoId(plantId));
  });

  it('stores the two beds of a transplant as UUID binaries', () => {
    const fromBedId = randomBedId();
    const toBedId = randomBedId();
    const entry = CultivationLogEntryMother.of(
      { type: 'transplant', scope: 'instance' },
      { details: { fromBedId, toBedId } }
    );

    expect(mapper.toMongoDocument(entry).details).toEqual({
      fromBedId: toMongoId(fromBedId),
      toBedId: toMongoId(toBedId)
    });
  });

  it('keeps a slug with the shape of a UUID as a text', () => {
    const slug = random.uuid();
    const entry = CultivationLogEntryMother.of(
      { type: 'treatment', scope: 'bed' },
      {
        details: {
          target: 'pest',
          product: { gardenInputSlug: slug },
          anomalySlug: slug
        }
      }
    );

    expect(mapper.toMongoDocument(entry).details).toEqual({
      target: 'pest',
      product: { gardenInputSlug: slug },
      anomalySlug: slug
    });
  });

  it('stores the day as a text and the recording as a date', () => {
    const document = mapper.toMongoDocument(CultivationLogEntryMother.forBed());

    expect(document.date).toBe(CultivationLogEntryMother.DEFAULT_DAY);
    expect(document.recordedAt).toEqual(CultivationLogEntryMother.RECORDED_AT);
  });

  it('leaves out the fields an entry does not hold', () => {
    const document = mapper.toMongoDocument(
      CultivationLogEntryMother.withoutOptionalFields()
    );

    expect(document).not.toHaveProperty('plantInstanceId');
    expect(document).not.toHaveProperty('plantId');
    expect(document).not.toHaveProperty('details');
    expect(document).not.toHaveProperty('notes');
  });
});
