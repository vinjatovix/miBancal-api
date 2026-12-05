import type { PlantRelationFilter } from '../../../../../../../src/Contexts/Agro/PlantRelations/domain/entities/types/PlantRelationFilter.js';
import { PlantRelationQueryMapper } from '../../../../../../../src/Contexts/Agro/PlantRelations/infrastructure/persistence/mappers/PlantRelationQueryMapper.js';
import { toMongoId } from '../../../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';

describe('PlantRelationQueryMapper', () => {
  const mapper = new PlantRelationQueryMapper();
  const plantAId = '00000000-0000-4000-8000-000000000001';
  const plantBId = '00000000-0000-4000-8000-000000000002';
  const familyId = '00000000-0000-4000-8000-000000000099';

  it('should return empty query when no filter is provided', () => {
    const query = mapper.toMongo({});

    expect(query).toEqual({});
  });

  it('should map sourcePlantId eq to MongoId binary', () => {
    const filter: PlantRelationFilter = {
      sourcePlantId: { eq: plantAId }
    };

    const query = mapper.toMongo(filter);

    expect(query).toEqual({
      sourcePlantId: toMongoId(plantAId)
    });
  });

  it('should map sourcePlantId in to array of MongoId binaries', () => {
    const filter: PlantRelationFilter = {
      sourcePlantId: { in: [plantAId, plantBId] }
    };

    const query = mapper.toMongo(filter);

    expect(query).toEqual({
      sourcePlantId: {
        $in: [toMongoId(plantAId), toMongoId(plantBId)]
      }
    });
  });

  it('should map targetPlantId eq to MongoId binary', () => {
    const filter: PlantRelationFilter = {
      targetPlantId: { eq: plantBId }
    };

    const query = mapper.toMongo(filter);

    expect(query).toEqual({
      targetPlantId: toMongoId(plantBId)
    });
  });

  it('should map targetPlantId in to array of MongoId binaries', () => {
    const filter: PlantRelationFilter = {
      targetPlantId: { in: [plantAId, plantBId] }
    };

    const query = mapper.toMongo(filter);

    expect(query).toEqual({
      targetPlantId: {
        $in: [toMongoId(plantAId), toMongoId(plantBId)]
      }
    });
  });

  it('should map plantId eq to an $or clause across modern and legacy fields', () => {
    const filter: PlantRelationFilter = {
      plantId: { eq: plantAId }
    };

    const query = mapper.toMongo(filter);

    expect(query).toEqual({
      $or: [
        { 'source.scope': 'plant', 'source.value': toMongoId(plantAId) },
        { 'target.scope': 'plant', 'target.value': toMongoId(plantAId) },
        { sourcePlantId: toMongoId(plantAId) },
        { targetPlantId: toMongoId(plantAId) }
      ]
    });
  });

  it('should map plantId in to an $or clause with $in arrays across modern and legacy fields', () => {
    const filter: PlantRelationFilter = {
      plantId: { in: [plantAId, plantBId] }
    };

    const query = mapper.toMongo(filter);

    expect(query).toEqual({
      $or: [
        {
          'source.scope': 'plant',
          'source.value': { $in: [toMongoId(plantAId), toMongoId(plantBId)] }
        },
        {
          'target.scope': 'plant',
          'target.value': { $in: [toMongoId(plantAId), toMongoId(plantBId)] }
        },
        { sourcePlantId: { $in: [toMongoId(plantAId), toMongoId(plantBId)] } },
        { targetPlantId: { $in: [toMongoId(plantAId), toMongoId(plantBId)] } }
      ]
    });
  });

  it('should map sourceScope eq condition', () => {
    const filter: PlantRelationFilter = {
      sourceScope: { eq: 'genus' }
    };

    const query = mapper.toMongo(filter);

    expect(query).toEqual({
      'source.scope': 'genus'
    });
  });

  it('should map targetScope eq condition', () => {
    const filter: PlantRelationFilter = {
      targetScope: { eq: 'all' }
    };

    const query = mapper.toMongo(filter);

    expect(query).toEqual({
      'target.scope': 'all'
    });
  });

  it('should map genus eq to an $or clause over source or target genus', () => {
    const filter: PlantRelationFilter = {
      genus: { eq: 'Solanum' }
    };

    const query = mapper.toMongo(filter);

    expect(query).toEqual({
      $or: [
        { 'source.scope': 'genus', 'source.value': 'Solanum' },
        { 'target.scope': 'genus', 'target.value': 'Solanum' }
      ]
    });
  });

  it('should map familyId eq to an $or clause over source or target family with binary value', () => {
    const filter: PlantRelationFilter = {
      familyId: { eq: familyId }
    };

    const query = mapper.toMongo(filter);

    expect(query).toEqual({
      $or: [
        { 'source.scope': 'family', 'source.value': toMongoId(familyId) },
        { 'target.scope': 'family', 'target.value': toMongoId(familyId) }
      ]
    });
  });

  it.each([['beneficial'], ['detrimental']] as const)(
    'should map type eq %s',
    (type) => {
      const filter: PlantRelationFilter = {
        type: { eq: type }
      };

      const query = mapper.toMongo(filter);

      expect(query).toEqual({ type });
    }
  );

  it('should map type in to $in condition', () => {
    const filter: PlantRelationFilter = {
      type: { in: ['beneficial', 'detrimental'] }
    };

    const query = mapper.toMongo(filter);

    expect(query).toEqual({
      type: { $in: ['beneficial', 'detrimental'] }
    });
  });

  it('should map mechanism eq', () => {
    const filter: PlantRelationFilter = {
      mechanism: { eq: 'pest_repellent' }
    };

    const query = mapper.toMongo(filter);

    expect(query).toEqual({
      mechanism: 'pest_repellent'
    });
  });

  it('should map mechanism in to $in condition', () => {
    const filter: PlantRelationFilter = {
      mechanism: { in: ['pest_repellent', 'nitrogen_fixer'] }
    };

    const query = mapper.toMongo(filter);

    expect(query).toEqual({
      mechanism: { $in: ['pest_repellent', 'nitrogen_fixer'] }
    });
  });

  it('should combine scalar query fields with $or clause', () => {
    const filter: PlantRelationFilter = {
      type: { eq: 'beneficial' },
      plantId: { eq: plantAId }
    };

    const query = mapper.toMongo(filter);

    expect(query).toEqual({
      type: 'beneficial',
      $or: [
        { 'source.scope': 'plant', 'source.value': toMongoId(plantAId) },
        { 'target.scope': 'plant', 'target.value': toMongoId(plantAId) },
        { sourcePlantId: toMongoId(plantAId) },
        { targetPlantId: toMongoId(plantAId) }
      ]
    });
  });

  it('should map appliesTo to a single $or clause with every tier on both sides', () => {
    const filter: PlantRelationFilter = {
      appliesTo: {
        plantIds: [plantAId, plantBId],
        genera: ['Solanum', 'Allium'],
        familyIds: [familyId]
      }
    };

    const query = mapper.toMongo(filter);

    const plants = { $in: [toMongoId(plantAId), toMongoId(plantBId)] };
    const genera = { $in: ['Solanum', 'Allium'] };
    const families = { $in: [toMongoId(familyId)] };
    expect(query).toEqual({
      $or: [
        { 'source.scope': 'plant', 'source.value': plants },
        { 'target.scope': 'plant', 'target.value': plants },
        { 'source.scope': 'genus', 'source.value': genera },
        { 'target.scope': 'genus', 'target.value': genera },
        { 'source.scope': 'family', 'source.value': families },
        { 'target.scope': 'family', 'target.value': families },
        { 'target.scope': 'all' }
      ]
    });
  });

  it('should keep only the plant and broadcast branches when no genus or family is resolved', () => {
    const filter: PlantRelationFilter = {
      appliesTo: { plantIds: [plantAId], genera: [], familyIds: [] }
    };

    const query = mapper.toMongo(filter);

    const plants = { $in: [toMongoId(plantAId)] };
    expect(query).toEqual({
      $or: [
        { 'source.scope': 'plant', 'source.value': plants },
        { 'target.scope': 'plant', 'target.value': plants },
        { 'target.scope': 'all' }
      ]
    });
  });

  it('should skip only the tier whose set is empty', () => {
    const filter: PlantRelationFilter = {
      appliesTo: { plantIds: [plantAId], genera: [], familyIds: [familyId] }
    };

    const query = mapper.toMongo(filter);

    const plants = { $in: [toMongoId(plantAId)] };
    const families = { $in: [toMongoId(familyId)] };
    expect(query).toEqual({
      $or: [
        { 'source.scope': 'plant', 'source.value': plants },
        { 'target.scope': 'plant', 'target.value': plants },
        { 'source.scope': 'family', 'source.value': families },
        { 'target.scope': 'family', 'target.value': families },
        { 'target.scope': 'all' }
      ]
    });
  });

  it('should combine appliesTo with the type and mechanism filters', () => {
    const filter: PlantRelationFilter = {
      type: { eq: 'beneficial' },
      mechanism: { in: ['pest_repellent'] },
      appliesTo: { plantIds: [plantAId], genera: [], familyIds: [] }
    };

    const query = mapper.toMongo(filter);

    const plants = { $in: [toMongoId(plantAId)] };
    expect(query).toEqual({
      type: 'beneficial',
      mechanism: { $in: ['pest_repellent'] },
      $or: [
        { 'source.scope': 'plant', 'source.value': plants },
        { 'target.scope': 'plant', 'target.value': plants },
        { 'target.scope': 'all' }
      ]
    });
  });

  it.each([
    ['eq', { eq: plantAId }],
    ['in', { in: [plantAId, plantBId] }]
  ])(
    'should never send appliesToPlantId %s to the database',
    (_operator, appliesToPlantId) => {
      const query = mapper.toMongo({ appliesToPlantId });

      expect(query).toEqual({});
    }
  );

  describe('sort mapping', () => {
    it.each([
      ['createdAt', 'metadata.createdAt'],
      ['id', '_id'],
      ['strength', 'strength'],
      ['type', 'type']
    ])('should map sort field %s to %s', (input, expected) => {
      expect(mapper.toSortField(input)).toBe(expected);
    });
  });
});
