import type { PlantFilter } from '../../../../../../../../src/Contexts/Agro/Plants/domain/entities/types/PlantFilter.js';
import { PlantStatus } from '../../../../../../../../src/Contexts/Agro/Plants/domain/entities/types/PlantStatus.js';
import { PlantQueryMapper } from '../../../../../../../../src/Contexts/Agro/Plants/infrastructure/persistence/mongo/mappers/PlantQueryMapper.js';
import { toMongoId } from '../../../../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';

describe('PlantQueryMapper', () => {
  const plantQueryMapper = new PlantQueryMapper();
  it('should return empty query if no filter', () => {
    const result = plantQueryMapper.toMongo({});
    expect(result).toEqual({});
  });

  it.each([
    ['edible', true],
    ['edible', false],
    ['toxic', true],
    ['toxic', false]
  ] as const)('should map %s eq %s to an exact match', (flag, value) => {
    const result = plantQueryMapper.toMongo({ [flag]: { eq: value } });

    expect(result).toEqual({ [`traits.ecological.${flag}`]: value });
  });

  it('should map family to $in', () => {
    const filter: PlantFilter = {
      family: { eq: 'fam_1' }
    };

    const result = plantQueryMapper.toMongo(filter);

    expect(result['identity.family']).toEqual({
      $in: ['fam_1']
    });
  });

  it('should map identity contains to $or with regex', () => {
    const filter: PlantFilter = {
      identity: { contains: 'rose' }
    };

    const result = plantQueryMapper.toMongo(filter);

    expect(result.$or).toBeDefined();
    expect(result.$or).toHaveLength(3);

    expect(result.$or).toEqual(
      expect.arrayContaining([
        { 'identity.name.primary': { $regex: 'rose', $options: 'i' } },
        { 'identity.name.aliases': { $regex: 'rose', $options: 'i' } },
        { 'identity.scientificName': { $regex: 'rose', $options: 'i' } }
      ])
    );
  });

  it('should map lifecycle eq', () => {
    const filter: PlantFilter = {
      lifeCycle: { eq: 'perennial' }
    };

    const result = plantQueryMapper.toMongo(filter);

    expect(result['traits.lifecycle']).toEqual({
      $eq: 'perennial'
    });
  });

  it('should map status eq', () => {
    const filter: PlantFilter = {
      status: { eq: PlantStatus.ACTIVE }
    };

    const result = plantQueryMapper.toMongo(filter);

    expect(result.status).toEqual(PlantStatus.ACTIVE);
  });

  it('should match plants that fit within available spacing', () => {
    const filter: PlantFilter = {
      spacingCm: { eq: 40 }
    };

    const result = plantQueryMapper.toMongo(filter);

    expect(result['traits.spacingCm.max']).toEqual({
      $lte: 40
    });
  });

  it('should match any overlapping sowing months', () => {
    const filter: PlantFilter = {
      sowingMonths: { hasAny: [3, 4] }
    };

    const result = plantQueryMapper.toMongo(filter);

    expect(result['phenology.sowing.months']).toEqual({
      $in: [3, 4]
    });
  });

  it('should match plants that match specific sowing month', () => {
    const filter: PlantFilter = {
      sowingMonths: { has: 5 }
    };

    const result = plantQueryMapper.toMongo(filter);

    expect(result['phenology.sowing.months']).toEqual({
      $eq: 5
    });
  });

  it('should match plants that match specific sowing months', () => {
    const filter: PlantFilter = {
      sowingMonths: { has: [5, 6] }
    };

    const result = plantQueryMapper.toMongo(filter);

    expect(result['phenology.sowing.months']).toEqual({
      $eq: [5, 6]
    });
  });

  it('should match sowing method', () => {
    const filter: PlantFilter = {
      sowingMethod: { eq: 'direct' }
    };

    const result = plantQueryMapper.toMongo(filter);

    expect(result['phenology.sowing.methods.direct']).toEqual({
      $exists: true
    });
  });

  it('should match plants whose ph range contains value', () => {
    const filter: PlantFilter = {
      soilPh: { eq: 6.5 }
    };

    const result = plantQueryMapper.toMongo(filter);

    expect(result['knowledge.soil.ph.min']).toEqual({ $lte: 6.5 });
    expect(result['knowledge.soil.ph.max']).toEqual({ $gte: 6.5 });
  });

  it('should match plants whose soil depth range contains value', () => {
    const filter: PlantFilter = {
      soilAvailableDepthCm: { eq: 20 }
    };

    const result = plantQueryMapper.toMongo(filter);

    expect(result['knowledge.soil.availableDepthCm.min']).toEqual({
      $lte: 20
    });
  });

  it('should match plants requiring less or equal light', () => {
    const filter: PlantFilter = {
      lightHoursMin: { eq: 6 }
    };

    const result = plantQueryMapper.toMongo(filter);

    expect(result['knowledge.light.hoursMin']).toEqual({
      $lte: 6
    });
  });

  it('should match light type', () => {
    const filter: PlantFilter = {
      lightType: { eq: 'full_sun' }
    };

    const result = plantQueryMapper.toMongo(filter);

    expect(result['knowledge.light.type']).toBe('full_sun');
  });

  it('should match root system type', () => {
    const filter: PlantFilter = {
      rootSystem: { eq: 'taproot' }
    };

    const result = plantQueryMapper.toMongo(filter);

    expect(result['knowledge.rootSystem.type']).toBe('taproot');
  });

  it('should combine multiple filters correctly', () => {
    const filter: PlantFilter = {
      family: { eq: 'fam_asteraceae' },
      spacingCm: { eq: 30 },
      soilPh: { eq: 6.5 }
    };

    const result = plantQueryMapper.toMongo(filter);

    expect(result).toEqual({
      'identity.family': { $in: ['fam_asteraceae'] },
      'traits.spacingCm.max': { $lte: 30 },
      'knowledge.soil.ph.min': { $lte: 6.5 },
      'knowledge.soil.ph.max': { $gte: 6.5 }
    });
  });

  it('should map id in/nin to _id correctly', () => {
    const filter: PlantFilter = {
      id: { in: ['id_1', 'id_2'], nin: ['id_3'] }
    };
    const result = plantQueryMapper.toMongo(filter);

    expect(result).toEqual({
      _id: { $in: ['id_1', 'id_2'], $nin: ['id_3'] }
    });
  });

  it('should map id in to _id', () => {
    const filter: PlantFilter = {
      id: { in: ['id_1'] }
    };
    const result = plantQueryMapper.toMongo(filter);

    expect(result).toEqual({
      _id: { $in: ['id_1'] }
    });
  });

  it('should map id nin to _id', () => {
    const filter: PlantFilter = {
      id: { nin: ['id_3'] }
    };
    const result = plantQueryMapper.toMongo(filter);

    expect(result).toEqual({
      _id: { $nin: ['id_3'] }
    });
  });

  describe('id filter', () => {
    const plantA = '0190a6a0-0000-7000-8000-000000000001';
    const plantB = '0190a6a0-0000-7000-8000-000000000002';

    it('should map id eq to a match on that one _id', () => {
      const result = plantQueryMapper.toMongo({ id: { eq: plantA } });

      expect(result).toEqual({ _id: { $in: [toMongoId(plantA)] } });
    });

    it('should keep nin alongside id eq', () => {
      const result = plantQueryMapper.toMongo({
        id: { eq: plantA, nin: [plantB] }
      });

      expect(result).toEqual({
        _id: { $in: [toMongoId(plantA)], $nin: [toMongoId(plantB)] }
      });
    });

    it('should map id in to $in over _id', () => {
      const result = plantQueryMapper.toMongo({ id: { in: [plantA, plantB] } });

      expect(result).toEqual({
        _id: { $in: [toMongoId(plantA), toMongoId(plantB)] }
      });
    });

    it('should map id in and nin together on _id', () => {
      const result = plantQueryMapper.toMongo({
        id: { in: [plantA], nin: [plantB] }
      });

      expect(result).toEqual({
        _id: { $in: [toMongoId(plantA)], $nin: [toMongoId(plantB)] }
      });
    });

    it('should keep an empty in so it matches no plant', () => {
      const result = plantQueryMapper.toMongo({ id: { in: [] } });

      expect(result).toEqual({ _id: { $in: [] } });
    });
  });

  it('should escape regex special characters in identity contains', () => {
    const filter: PlantFilter = {
      identity: { contains: 'ro.se*[]' }
    };

    const result = plantQueryMapper.toMongo(filter) as {
      $or: Array<Record<string, unknown>>;
    };

    expect(result.$or).toEqual(
      expect.arrayContaining([
        {
          'identity.name.primary': {
            $regex: String.raw`ro\.se\*\[\]`,
            $options: 'i'
          }
        },
        {
          'identity.name.aliases': {
            $regex: String.raw`ro\.se\*\[\]`,
            $options: 'i'
          }
        },
        {
          'identity.scientificName': {
            $regex: String.raw`ro\.se\*\[\]`,
            $options: 'i'
          }
        }
      ])
    );
  });

  describe('identity text operators', () => {
    const IDENTITY_PATHS = [
      'identity.name.primary',
      'identity.name.aliases',
      'identity.scientificName'
    ];

    it.each([
      ['eq', 'Tomate', 'Tomate'],
      ['in', ['Tomate', 'Apio'], { $in: ['Tomate', 'Apio'] }],
      ['startsWith', 'To(m', { $regex: String.raw`^To\(m`, $options: 'i' }],
      ['endsWith', 'a.e', { $regex: String.raw`a\.e$`, $options: 'i' }]
    ])(
      'should map identity %s to $or over the name paths',
      (operator, value, condition) => {
        const filter = { identity: { [operator]: value } } as PlantFilter;

        const result = plantQueryMapper.toMongo(filter);

        expect(result).toEqual({
          $or: IDENTITY_PATHS.map((path) => ({ [path]: condition }))
        });
      }
    );
  });

  it.each([
    [
      'family in',
      { family: { in: ['fam_1', 'fam_2'] } },
      { 'identity.family': { $in: ['fam_1', 'fam_2'] } }
    ],
    [
      'lifeCycle in',
      { lifeCycle: { in: ['annual', 'biennial'] } },
      { 'traits.lifecycle': { $in: ['annual', 'biennial'] } }
    ],
    [
      'lightType in',
      { lightType: { in: ['full_sun', 'shade'] } },
      { 'knowledge.light.type': { $in: ['full_sun', 'shade'] } }
    ],
    [
      'rootSystem in',
      { rootSystem: { in: ['fibrous'] } },
      { 'knowledge.rootSystem.type': { $in: ['fibrous'] } }
    ],
    [
      'lightType contains',
      { lightType: { contains: 'sun' } },
      { 'knowledge.light.type': { $regex: 'sun', $options: 'i' } }
    ],
    [
      'lightType startsWith',
      { lightType: { startsWith: 'full' } },
      { 'knowledge.light.type': { $regex: '^full', $options: 'i' } }
    ],
    [
      'rootSystem endsWith',
      { rootSystem: { endsWith: 'root' } },
      { 'knowledge.rootSystem.type': { $regex: 'root$', $options: 'i' } }
    ],
    [
      'rootSystem contains with pattern characters',
      { rootSystem: { contains: '.*' } },
      {
        'knowledge.rootSystem.type': { $regex: String.raw`\.\*`, $options: 'i' }
      }
    ],
    [
      'sowingMethod in',
      { sowingMethod: { in: ['direct', 'starter'] } },
      {
        $or: [
          { 'phenology.sowing.methods.direct': { $exists: true } },
          { 'phenology.sowing.methods.starter': { $exists: true } }
        ]
      }
    ]
  ])('should map %s', (_label, filter, expected) => {
    const result = plantQueryMapper.toMongo(filter as PlantFilter);

    expect(result).toEqual(expected);
  });

  describe('genus filter', () => {
    it('should map genus.eq to identity.genus exact match', () => {
      const filter: PlantFilter = { genus: { eq: 'Allium' } };
      const result = plantQueryMapper.toMongo(filter);
      expect(result).toEqual({ 'identity.genus': 'Allium' });
    });

    it('should map genus.in to identity.genus $in', () => {
      const filter: PlantFilter = { genus: { in: ['Allium', 'Ocimum'] } };
      const result = plantQueryMapper.toMongo(filter);
      expect(result).toEqual({
        'identity.genus': { $in: ['Allium', 'Ocimum'] }
      });
    });
  });

  describe('anomaly filter', () => {
    it('matches the plants whose anomalies list holds the slug', () => {
      const filter: PlantFilter = { anomaly: { eq: 'pulgones' } };

      expect(plantQueryMapper.toMongo(filter)).toEqual({
        anomalies: 'pulgones'
      });
    });

    it('matches the plants whose anomalies list holds any of the slugs', () => {
      const filter: PlantFilter = {
        anomaly: { in: ['pulgones', 'fusarium'] }
      };

      expect(plantQueryMapper.toMongo(filter)).toEqual({
        anomalies: { $in: ['pulgones', 'fusarium'] }
      });
    });

    it('combines with another filter so both must hold', () => {
      const filter: PlantFilter = {
        anomaly: { eq: 'pulgones' },
        edible: { eq: true }
      };

      expect(plantQueryMapper.toMongo(filter)).toEqual({
        anomalies: 'pulgones',
        'traits.ecological.edible': true
      });
    });
  });

  it('should keep both $or clauses when identity and sowingMethod in are combined', () => {
    const filter: PlantFilter = {
      identity: { startsWith: 'Tom' },
      sowingMethod: { in: ['direct', 'starter'] }
    };

    const result = plantQueryMapper.toMongo(filter);

    expect(result).not.toHaveProperty('$or');
    expect(result.$and).toEqual([
      {
        $or: [
          { 'identity.name.primary': { $regex: '^Tom', $options: 'i' } },
          { 'identity.name.aliases': { $regex: '^Tom', $options: 'i' } },
          { 'identity.scientificName': { $regex: '^Tom', $options: 'i' } }
        ]
      },
      {
        $or: [
          { 'phenology.sowing.methods.direct': { $exists: true } },
          { 'phenology.sowing.methods.starter': { $exists: true } }
        ]
      }
    ]);
  });
});
