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

  it('stores the nursery of a planting and reads it back', () => {
    const entry = CultivationLogEntryMother.seedlingPlanting({
      nursery: CultivationLogEntryMother.NURSERY
    });
    const document = mapper.toMongoDocument(entry);

    expect(document.details).toEqual({
      nursery: CultivationLogEntryMother.NURSERY
    });
    expect(mapper.fromMongoDocument(document).toPrimitives()).toStrictEqual(
      entry.toPrimitives()
    );
  });

  it('stores a planting without a nursery without details', () => {
    const entry = CultivationLogEntryMother.seedlingPlanting();
    const document = mapper.toMongoDocument(entry);

    expect(document).not.toHaveProperty('details');
    expect(mapper.fromMongoDocument(document).toPrimitives()).toStrictEqual(
      entry.toPrimitives()
    );
  });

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

  it('stores the crops of a set as UUID binaries in the order sent and reads them back', () => {
    const sent = [randomPlantInstanceId(), randomPlantInstanceId()];

    for (const plantInstanceIds of [sent, sent.toReversed()]) {
      const entry = CultivationLogEntryMother.forCrops({ plantInstanceIds });

      const document = mapper.toMongoDocument(entry);

      expect(document.plantInstanceIds).toEqual(
        plantInstanceIds.map((id) => toMongoId(id))
      );
      expect(document).not.toHaveProperty('plantInstanceId');
      expect(mapper.fromMongoDocument(document).toPrimitives()).toStrictEqual(
        entry.toPrimitives()
      );
    }
  });

  it.each([
    ['one crop', CultivationLogEntryMother.forCrop()],
    ['a whole bed', CultivationLogEntryMother.forBed()]
  ])('stores and reads back no set for an entry of %s', (_label, entry) => {
    const document = mapper.toMongoDocument(entry);

    expect(document).not.toHaveProperty('plantInstanceIds');
    expect(mapper.fromMongoDocument(document).toPrimitives()).toStrictEqual(
      entry.toPrimitives()
    );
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

  it.each([
    { type: 'transplant', scope: 'instance' },
    { type: 'prickingOut', scope: 'crops' }
  ] as const)('stores the two beds of a $type as UUID binaries', (kind) => {
    const fromBedId = randomBedId();
    const toBedId = randomBedId();
    const entry = CultivationLogEntryMother.of(kind, {
      details: { fromBedId, toBedId }
    });

    expect(mapper.toMongoDocument(entry).details).toEqual({
      fromBedId: toMongoId(fromBedId),
      toBedId: toMongoId(toBedId)
    });
  });

  it.each(CultivationLogEntryMother.KINDS)(
    'stores no null in a $type with scope $scope',
    (kind) => {
      for (const level of ['minimum', 'full'] as const) {
        const document = mapper.toMongoDocument(
          CultivationLogEntryMother.of(kind, {}, level)
        );

        expect(JSON.stringify(document)).not.toContain('null');
      }
    }
  );

  it('stores the location that a crop left as a UUID binary and reads it back', () => {
    const entry = CultivationLogEntryMother.betweenLocations({ version: 1 });

    const document = mapper.toMongoDocument(entry);

    expect(document.originLocationId).toEqual(
      toMongoId(entry.originLocationId ?? '')
    );
    expect(mapper.fromMongoDocument(document).toPrimitives()).toStrictEqual(
      entry.toPrimitives()
    );
  });

  it('reads an old entry back without new fields', () => {
    const old = CultivationLogEntryMother.withoutOptionalFields();

    const document = mapper.toMongoDocument(old);
    const restored = mapper.fromMongoDocument(document).toPrimitives();

    for (const field of [
      'recordedBy',
      'originLocationId',
      'originLocationName',
      'version'
    ]) {
      expect(document).not.toHaveProperty(field);
      expect(restored).not.toHaveProperty(field);
    }
    expect(Object.values(document)).not.toContain(null);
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

  it.each([
    'watering',
    'fertilization',
    'pruning',
    'harvest',
    'treatment',
    'transplant',
    'recovery',
    'handover'
  ] as const)(
    'reads an earlier stored %s entry with the same content and writing nothing',
    (type) => {
      const entry = CultivationLogEntryMother.of(
        { type, scope: type === 'transplant' ? 'instance' : 'bed' },
        {},
        'minimum'
      );
      const document = mapper.toMongoDocument(entry);

      const restored = mapper.fromMongoDocument(document);

      expect(restored.toPrimitives()).toStrictEqual(entry.toPrimitives());
      expect(mapper.toMongoDocument(restored)).toStrictEqual(document);
    }
  );

  it('reads an earlier stored transplant to a seedbed as a transplant with the same content and writing nothing', () => {
    const fromBedId = randomBedId();
    const toSeedbedId = randomBedId();
    const entry = CultivationLogEntryMother.of(
      { type: 'transplant', scope: 'instance' },
      { details: { fromBedId, toBedId: toSeedbedId } },
      'minimum'
    );
    const document = mapper.toMongoDocument(entry);

    const restored = mapper.fromMongoDocument(document);

    expect(restored.type).toBe('transplant');
    expect(restored.toPrimitives()).toStrictEqual(entry.toPrimitives());
    expect(mapper.toMongoDocument(restored)).toStrictEqual(document);
  });
});
