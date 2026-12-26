import httpStatus from 'http-status';

import {
  createPlantRequest,
  deletePlantRequest,
  getPlantByIdRequest,
  listPlantsRequest,
  updatePlantRequest
} from '../../../../../src/apps/agroApi/controllers/Plants/requestSchemas.js';
import {
  getValidatedRequest,
  type RequestSchemas
} from '../../../../../src/apps/agroApi/middlewares/validateRequest.js';
import { REQUEST_LIMITS } from '../../../../../src/apps/agroApi/shared/requestSchemas.js';
import { randomPlantId } from '../../../../../src/Contexts/Agro/Plants/domain/PlantId.js';
import { HttpError } from '../../../../../src/shared/errors/index.js';
import { random } from '../../../../Contexts/shared/fixtures/random.js';
import { withPath, withoutPath } from '../../../../shared/dto/editPath.js';
import {
  buildRequest,
  buildResponse,
  runWithValidation
} from '../../shared/fixtures/httpFakes.js';
import {
  buildCreatePlantBodyWithThermal,
  buildFullCreatePlantBody,
  buildMinimalCreatePlantBody,
  buildPruningEntryBody,
  buildResourceBody,
  buildThermalBody,
  buildThermalMilestoneBody,
  buildThermalUpdateBody
} from './fixtures/plantBodies.js';

type RequestParts = Parameters<typeof buildRequest>[0];

const validate = (
  schemas: RequestSchemas,
  parts: RequestParts
): Promise<unknown> =>
  runWithValidation(schemas, buildRequest(parts), buildResponse().res);

const errorsOf = async (
  schemas: RequestSchemas,
  parts: RequestParts
): Promise<Record<string, string>> => {
  const error = await validate(schemas, parts);

  expect(error).toBeInstanceOf(HttpError);
  expect((error as HttpError).statusCode).toBe(httpStatus.BAD_REQUEST);

  return (error as HttpError).errors ?? {};
};

describe('Plant requestSchemas', () => {
  describe('createPlantRequest', () => {
    it('should accept a valid minimal payload', async () => {
      const body = buildMinimalCreatePlantBody();

      const error = await validate(createPlantRequest, { body });

      expect(error).toBeUndefined();
    });

    it('should accept a valid full payload', async () => {
      const body = buildFullCreatePlantBody();

      const error = await validate(createPlantRequest, { body });

      expect(error).toBeUndefined();
    });

    it('should accept a payload that omits the optional phenology.sowing', async () => {
      const body = withoutPath(
        buildMinimalCreatePlantBody(),
        'phenology.sowing'
      );

      const error = await validate(createPlantRequest, { body });

      expect(error).toBeUndefined();
    });

    it.each([['id'], ['identity'], ['traits'], ['phenology'], ['knowledge']])(
      'should reject when top-level field "%s" is missing',
      async (field) => {
        const body = buildMinimalCreatePlantBody();
        delete body[field];

        const errors = await errorsOf(createPlantRequest, { body });

        expect(errors).toHaveProperty(field);
      }
    );

    it.each([
      ['identity.scientificName'],
      ['identity.family'],
      ['identity.name.primary'],
      ['traits.lifecycle'],
      ['traits.size.height'],
      ['traits.spacingCm'],
      ['knowledge.rootSystem'],
      ['knowledge.soil'],
      ['knowledge.light'],
      ['knowledge.propagation']
    ])(
      'should reject when nested required field "%s" is missing',
      async (fieldPath) => {
        const body = withoutPath(buildMinimalCreatePlantBody(), fieldPath);

        const errors = await errorsOf(createPlantRequest, { body });

        expect(errors).toHaveProperty([fieldPath]);
      }
    );

    it.each([
      ['identity.name.primary'],
      ['identity.scientificName'],
      ['identity.family'],
      ['knowledge.rootSystem.type'],
      ['knowledge.light.type'],
      ['knowledge.watering.frequency'],
      ['phenology.harvest.description']
    ])(
      'should reject empty or whitespace-only string at "%s"',
      async (fieldPath) => {
        const body = withPath(buildFullCreatePlantBody(), fieldPath, '   ');

        const errors = await errorsOf(createPlantRequest, { body });

        expect(errors).toHaveProperty([fieldPath]);
      }
    );

    it.each([
      ['knowledge.pruning', 'type', buildPruningEntryBody({ type: '   ' })],
      [
        'knowledge.pruning',
        'intensity',
        buildPruningEntryBody({ intensity: '   ' })
      ],
      ['knowledge.resources', 'type', buildResourceBody({ type: '   ' })]
    ])(
      'should reject a whitespace-only %s.0.%s',
      async (listPath, field, entry) => {
        const body = withPath(buildFullCreatePlantBody(), listPath, [entry]);

        const errors = await errorsOf(createPlantRequest, { body });

        expect(errors).toHaveProperty([`${listPath}.0.${field}`]);
      }
    );

    it.each(['Image', 'link'])(
      'should reject the resource type "%s" outside the enum',
      async (type) => {
        const body = withPath(
          buildFullCreatePlantBody(),
          'knowledge.resources',
          [buildResourceBody({ type: 'image' }), buildResourceBody({ type })]
        );

        const errors = await errorsOf(createPlantRequest, { body });

        expect(errors).toHaveProperty(['knowledge.resources.1.type']);
      }
    );

    it.each(['image', 'article', 'video'])(
      'should accept the resource type "%s"',
      async (type) => {
        const body = withPath(
          buildFullCreatePlantBody(),
          'knowledge.resources',
          [buildResourceBody({ type: 'image' }), buildResourceBody({ type })]
        );

        const error = await validate(createPlantRequest, { body });

        expect(error).toBeUndefined();
      }
    );

    it('should reject an empty knowledge.rootSystem', async () => {
      const body = withPath(
        buildMinimalCreatePlantBody(),
        'knowledge.rootSystem',
        {}
      );

      const errors = await errorsOf(createPlantRequest, { body });

      expect(errors).toHaveProperty(['knowledge.rootSystem.type']);
      expect(errors).toHaveProperty(['knowledge.rootSystem.depthCm']);
      expect(errors).toHaveProperty(['knowledge.rootSystem.spreadCm']);
    });

    it('should reject invalid UUID for id', async () => {
      const body = buildMinimalCreatePlantBody({ id: 'invalid-uuid-123' });

      const errors = await errorsOf(createPlantRequest, { body });

      expect(errors).toHaveProperty(['id']);
    });

    it.each([
      ['month 0 is less than 1', [0], 'phenology.sowing.months.0'],
      ['month 13 is greater than 12', [13], 'phenology.sowing.months.0'],
      ['empty months array', [], 'phenology.sowing.months']
    ])(
      'should reject invalid sowing months (%s)',
      async (_, months, expectedPath) => {
        const body = withPath(
          buildMinimalCreatePlantBody(),
          'phenology.sowing.months',
          months
        );

        const errors = await errorsOf(createPlantRequest, { body });

        expect(errors).toHaveProperty([expectedPath]);
      }
    );

    it('should leave the order of range bounds to the domain', async () => {
      const body = withPath(
        buildMinimalCreatePlantBody(),
        'traits.size.height',
        { min: 100, max: 20 }
      );

      const error = await validate(createPlantRequest, { body });

      expect(error).toBeUndefined();
    });

    it('should reject invalid pollination type', async () => {
      const body = withPath(
        buildMinimalCreatePlantBody(),
        'phenology.flowering.pollination',
        { types: ['invalid_type'] }
      );

      const errors = await errorsOf(createPlantRequest, { body });

      expect(errors).toHaveProperty([
        'phenology.flowering.pollination.types.0'
      ]);
    });

    it('should reject an empty list of pollination types', async () => {
      const body = withPath(
        buildMinimalCreatePlantBody(),
        'phenology.flowering.pollination',
        { types: [] }
      );

      const errors = await errorsOf(createPlantRequest, { body });

      expect(errors).toHaveProperty(['phenology.flowering.pollination.types']);
    });

    it('should leave repeated pollination types to the domain', async () => {
      const body = withPath(
        buildMinimalCreatePlantBody(),
        'phenology.flowering.pollination',
        { types: ['wind', 'wind'] }
      );

      const error = await validate(createPlantRequest, { body });

      expect(error).toBeUndefined();
    });

    it.each([
      ['Snake_Case', 'seed_cutting'],
      ['kebab-case', 'seed-cutting'],
      ['PascalCase', 'SeedCutting']
    ])(
      'should reject non-camelCase propagation method key "%s"',
      async (_, key) => {
        const body = withPath(
          buildMinimalCreatePlantBody(),
          'knowledge.propagation.methods',
          { [key]: { seasons: ['spring'] } }
        );

        const errors = await errorsOf(createPlantRequest, { body });

        expect(
          Object.keys(errors).some((path) =>
            path.startsWith('knowledge.propagation.methods')
          )
        ).toBe(true);
      }
    );

    it('should accept a plant that never flowers nor is harvested', async () => {
      const body = withPath(
        withPath(buildMinimalCreatePlantBody(), 'phenology.flowering', {
          months: []
        }),
        'phenology.harvest',
        { months: [] }
      );

      const error = await validate(createPlantRequest, { body });

      expect(error).toBeUndefined();
    });

    it('should accept a plant without flowering nor harvest sections', async () => {
      const body = withoutPath(
        withoutPath(buildMinimalCreatePlantBody(), 'phenology.flowering'),
        'phenology.harvest'
      );

      const error = await validate(createPlantRequest, { body });

      expect(error).toBeUndefined();
    });

    it('should reject a pollination without types', async () => {
      const body = withPath(
        buildFullCreatePlantBody(),
        'phenology.flowering.pollination',
        { agents: ['bee'] }
      );

      const errors = await errorsOf(createPlantRequest, { body });

      expect(errors).toHaveProperty(['phenology.flowering.pollination.types']);
    });

    it.each([
      ['knowledge.light.type', 'knowledge.light', { hoursMin: 6 }],
      [
        'knowledge.watering.frequency',
        'knowledge.watering',
        { conditions: ['dry surface'] }
      ]
    ])(
      'should reject knowledge without "%s"',
      async (fieldPath, sectionPath, section) => {
        const body = withPath(
          buildMinimalCreatePlantBody(),
          sectionPath,
          section
        );

        const errors = await errorsOf(createPlantRequest, { body });

        expect(errors).toHaveProperty([fieldPath]);
      }
    );

    it.each([
      ['pruning', 'knowledge.pruning', ['Annual spring pruning']],
      ['resources', 'knowledge.resources', ['https://example.com/tomato']]
    ])('should reject %s given as plain strings', async (_, path, value) => {
      const body = withPath(buildMinimalCreatePlantBody(), path, value);

      const errors = await errorsOf(createPlantRequest, { body });

      expect(errors).toHaveProperty([`${path}.0`]);
    });

    it.each([
      ['an unknown season', ['year_round'], 'knowledge.pruning.0.seasons.0'],
      ['no season', [], 'knowledge.pruning.0.seasons']
    ])(
      'should reject a pruning entry with %s',
      async (_, seasons, errorPath) => {
        const body = withPath(
          buildMinimalCreatePlantBody(),
          'knowledge.pruning',
          [
            {
              type: 'maintenance',
              intensity: 'light',
              seasons,
              frequencyPerYear: 1
            }
          ]
        );

        const errors = await errorsOf(createPlantRequest, { body });

        expect(errors).toHaveProperty([errorPath]);
      }
    );

    it('should reject the former single season of a propagation method', async () => {
      const body = withPath(
        buildMinimalCreatePlantBody(),
        'knowledge.propagation.methods',
        { seed: { season: 'spring' } }
      );

      const errors = await errorsOf(createPlantRequest, { body });

      expect(errors).toHaveProperty(
        ['knowledge.propagation.methods.seed.season'],
        'Unknown field'
      );
    });

    it.each([
      ['javascript:alert(1)'],
      ['ftp://example.com/tomato'],
      ['not a url']
    ])('should reject the resource URL "%s"', async (url) => {
      const body = withPath(
        buildMinimalCreatePlantBody(),
        'knowledge.resources',
        [{ type: 'article', url }]
      );

      const errors = await errorsOf(createPlantRequest, { body });

      expect(errors).toHaveProperty(['knowledge.resources.0.url']);
    });

    describe('size limits', () => {
      const tooMany = <T>(item: T): T[] =>
        Array.from({ length: REQUEST_LIMITS.listItems + 1 }, () => item);

      it.each([
        ['identity.name.primary', 'x'.repeat(REQUEST_LIMITS.shortText + 1)],
        [
          'phenology.harvest.description',
          'x'.repeat(REQUEST_LIMITS.longText + 1)
        ],
        ['identity.name.aliases', tooMany('alias')],
        ['knowledge.notes', tooMany('note')]
      ])('should reject an oversized "%s"', async (path, value) => {
        const body = withPath(buildFullCreatePlantBody(), path, value);

        const errors = await errorsOf(createPlantRequest, { body });

        expect(errors).toHaveProperty([path]);
      });

      it.each([
        ['identity.name.primary', 'x'.repeat(REQUEST_LIMITS.shortText)],
        ['identity.name.aliases', ['x'.repeat(REQUEST_LIMITS.shortText)]],
        ['phenology.harvest.description', 'x'.repeat(REQUEST_LIMITS.longText)]
      ])(
        'should not count the padding of "%s" against its limit',
        async (path, value) => {
          const padded = Array.isArray(value)
            ? value.map((item) => `  ${item}  `)
            : `  ${value}  `;
          const body = withPath(buildFullCreatePlantBody(), path, padded);

          const error = await validate(createPlantRequest, { body });

          expect(error).toBeUndefined();
        }
      );

      it('should reject too many propagation methods', async () => {
        const methods = Object.fromEntries(
          Array.from({ length: REQUEST_LIMITS.recordKeys + 1 }, (_, i) => [
            `method${String.fromCodePoint(97 + i)}`,
            {}
          ])
        );
        const body = withPath(
          buildMinimalCreatePlantBody(),
          'knowledge.propagation.methods',
          methods
        );

        const errors = await errorsOf(createPlantRequest, { body });

        expect(errors).toHaveProperty(['knowledge.propagation.methods']);
      });
    });

    it('should reject an unknown top-level property', async () => {
      const body = buildMinimalCreatePlantBody({ extraField: 'unexpected' });

      const errors = await errorsOf(createPlantRequest, { body });

      expect(errors).toHaveProperty(['extraField'], 'Unknown field');
    });

    it('should reject a body without knowledge.resources', async () => {
      const body = withoutPath(
        buildMinimalCreatePlantBody(),
        'knowledge.resources'
      );

      const errors = await errorsOf(createPlantRequest, { body });

      expect(errors).toHaveProperty(['knowledge.resources']);
    });

    it('should reject an unknown nested property', async () => {
      const body = withPath(
        buildMinimalCreatePlantBody(),
        'identity.extraProp',
        'unexpected'
      );

      const errors = await errorsOf(createPlantRequest, { body });

      expect(errors).toHaveProperty(['identity.extraProp'], 'Unknown field');
    });

    it('should reject unknown query parameters', async () => {
      const body = buildMinimalCreatePlantBody();
      const query = { extraQuery: 'not-allowed' };

      const errors = await errorsOf(createPlantRequest, { body, query });

      expect(Object.values(errors)).toContain('Unknown field');
    });
  });

  describe('updatePlantRequest', () => {
    const validId = randomPlantId();
    const params = { id: validId };
    const validBody = { identity: { scientificName: 'Solanum lycopersicum' } };

    it('should accept a partial update with a valid UUID param', async () => {
      const error = await validate(updatePlantRequest, {
        params,
        body: validBody
      });

      expect(error).toBeUndefined();
    });

    it('should accept an empty body as a no-op', async () => {
      const error = await validate(updatePlantRequest, { params, body: {} });

      expect(error).toBeUndefined();
    });

    it('should accept ecological keys and null to remove them', async () => {
      const body = { traits: { ecological: { edible: true, toxic: null } } };

      const error = await validate(updatePlantRequest, { params, body });

      expect(error).toBeUndefined();
    });

    it('should accept toxicity notes and null to remove them', async () => {
      const set = {
        traits: { ecological: { toxicityNotes: 'Hojas tóxicas' } }
      };
      const remove = { traits: { ecological: { toxicityNotes: null } } };

      expect(
        await validate(updatePlantRequest, { params, body: set })
      ).toBeUndefined();
      expect(
        await validate(updatePlantRequest, { params, body: remove })
      ).toBeUndefined();
    });

    it('should reject blank toxicity notes', async () => {
      const body = { traits: { ecological: { toxicityNotes: '   ' } } };

      const errors = await errorsOf(updatePlantRequest, { params, body });

      expect(errors).toHaveProperty(['traits.ecological.toxicityNotes']);
    });

    it('should reject an ecological key that is not a boolean', async () => {
      const body = { traits: { ecological: { toxic: 'yes' } } };

      const errors = await errorsOf(updatePlantRequest, { params, body });

      expect(errors).toHaveProperty(['traits.ecological.toxic']);
    });

    it('should reject a missing body', async () => {
      const errors = await errorsOf(updatePlantRequest, { params });

      expect(errors).toHaveProperty(['body']);
    });

    it('should reject an invalid UUID in params', async () => {
      const errors = await errorsOf(updatePlantRequest, {
        params: { id: 'invalid-uuid-456' },
        body: validBody
      });

      expect(errors).toHaveProperty(['id']);
    });

    it('should reject id supplied in the body as an unknown field', async () => {
      const body = { ...validBody, id: validId };

      const errors = await errorsOf(updatePlantRequest, { params, body });

      expect(errors).toHaveProperty(['id'], 'Unknown field');
    });

    it.each([
      [
        'flowering alone',
        {
          phenology: {
            flowering: { months: [4, 5], pollination: { types: ['insect'] } }
          }
        }
      ],
      [
        'harvest alone',
        {
          phenology: {
            harvest: { months: [6, 7], description: 'Fresh harvest' }
          }
        }
      ],
      ['rootSystem alone', { knowledge: { rootSystem: { type: 'taproot' } } }],
      [
        'pruning alone',
        {
          knowledge: {
            pruning: [
              {
                type: 'maintenance',
                intensity: 'light',
                seasons: ['spring'],
                frequencyPerYear: 1
              }
            ]
          }
        }
      ],
      [
        'pollination agents alone',
        { phenology: { flowering: { pollination: { agents: ['bee'] } } } }
      ],
      [
        'the seasons of a propagation method',
        {
          knowledge: {
            propagation: {
              methods: { seed: { seasons: ['autumn', 'winter'] } }
            }
          }
        }
      ],
      [
        'only the min bound of a range',
        { traits: { size: { height: { min: 40 } } } }
      ],
      [
        'only the max bound of a range',
        { traits: { size: { height: { max: 120 } } } }
      ],
      [
        'both bounds of a range',
        { traits: { size: { height: { min: 40, max: 120 } } } }
      ]
    ])('should accept a partial mutation of %s', async (_, body) => {
      const error = await validate(updatePlantRequest, { params, body });

      expect(error).toBeUndefined();
    });

    it.each([
      ['identity.name.primary', { identity: { name: { primary: '   ' } } }],
      ['identity.scientificName', { identity: { scientificName: '   ' } }],
      ['identity.family', { identity: { family: '   ' } }],
      [
        'knowledge.rootSystem.type',
        { knowledge: { rootSystem: { type: '   ' } } }
      ],
      ['knowledge.light.type', { knowledge: { light: { type: '   ' } } }],
      [
        'knowledge.watering.frequency',
        { knowledge: { watering: { frequency: '   ' } } }
      ],
      [
        'knowledge.pruning.0.type',
        { knowledge: { pruning: [buildPruningEntryBody({ type: '   ' })] } }
      ],
      [
        'knowledge.pruning.0.intensity',
        {
          knowledge: { pruning: [buildPruningEntryBody({ intensity: '   ' })] }
        }
      ],
      [
        'knowledge.resources.0.type',
        { knowledge: { resources: [buildResourceBody({ type: '   ' })] } }
      ],
      [
        'phenology.harvest.description',
        { phenology: { harvest: { description: '   ' } } }
      ]
    ])(
      'should reject a whitespace-only string at "%s"',
      async (fieldPath, body) => {
        const errors = await errorsOf(updatePlantRequest, { params, body });

        expect(errors).toHaveProperty([fieldPath]);
      }
    );

    it('should reject a resource type outside the enum', async () => {
      const body = {
        knowledge: { resources: [buildResourceBody({ type: 'Image' })] }
      };

      const errors = await errorsOf(updatePlantRequest, { params, body });

      expect(errors).toHaveProperty(['knowledge.resources.0.type']);
    });

    it.each([
      ['identity.name.primary', { identity: { name: { primary: null } } }],
      ['identity.scientificName', { identity: { scientificName: null } }],
      ['identity.family', { identity: { family: null } }],
      ['knowledge.rootSystem', { knowledge: { rootSystem: null } }]
    ])(
      'should reject null at non-clearable field "%s"',
      async (fieldPath, body) => {
        const errors = await errorsOf(updatePlantRequest, { params, body });

        expect(errors).toHaveProperty([fieldPath]);
      }
    );

    it.each([
      ['identity.name.aliases', { identity: { name: { aliases: null } } }],
      [
        'phenology.sowing.methods.starter',
        { phenology: { sowing: { methods: { starter: null } } } }
      ],
      [
        'phenology.flowering.pollination',
        { phenology: { flowering: { pollination: null } } }
      ],
      [
        'phenology.flowering.pollination.agents',
        { phenology: { flowering: { pollination: { agents: null } } } }
      ],
      [
        'phenology.harvest.description',
        { phenology: { harvest: { description: null } } }
      ],
      ['knowledge.watering', { knowledge: { watering: null } }],
      [
        'knowledge.watering.conditions',
        { knowledge: { watering: { conditions: null } } }
      ],
      [
        'knowledge.light.preference',
        { knowledge: { light: { preference: null } } }
      ],
      ['knowledge.pruning', { knowledge: { pruning: null } }],
      ['knowledge.ecology', { knowledge: { ecology: null } }],
      [
        'knowledge.ecology.strategicBenefits',
        { knowledge: { ecology: { strategicBenefits: null } } }
      ],
      ['knowledge.resources', { knowledge: { resources: null } }],
      ['knowledge.notes', { knowledge: { notes: null } }],
      [
        'a propagation method',
        { knowledge: { propagation: { methods: { seed: null } } } }
      ],
      [
        'the fields of a propagation method',
        {
          knowledge: {
            propagation: {
              methods: {
                seed: {
                  seasons: null,
                  estimatedTimeWeeks: null,
                  bestPractices: null
                }
              }
            }
          }
        }
      ]
    ])('should accept null to remove %s', async (_, body) => {
      const error = await validate(updatePlantRequest, { params, body });

      expect(error).toBeUndefined();
    });

    it.each([
      ['knowledge.soil', { knowledge: { soil: null } }],
      ['knowledge.light', { knowledge: { light: null } }],
      [
        'knowledge.light.hoursMin',
        { knowledge: { light: { hoursMin: null } } }
      ],
      ['knowledge.propagation', { knowledge: { propagation: null } }],
      [
        'knowledge.watering.frequency',
        { knowledge: { watering: { frequency: null } } }
      ],
      [
        'phenology.flowering.pollination.types',
        { phenology: { flowering: { pollination: { types: null } } } }
      ],
      ['phenology.harvest.months', { phenology: { harvest: { months: null } } }]
    ])('should reject null at required field "%s"', async (fieldPath, body) => {
      const errors = await errorsOf(updatePlantRequest, { params, body });

      expect(errors).toHaveProperty([fieldPath]);
    });

    it('should reject unknown query parameters', async () => {
      const query = { extraQuery: 'not-allowed' };

      const errors = await errorsOf(updatePlantRequest, {
        params,
        query,
        body: validBody
      });

      expect(errors).toHaveProperty(['extraQuery'], 'Unknown field');
    });

    it('should reject unknown properties in the body', async () => {
      const body = { ...validBody, unknownProperty: 'disallowed' };

      const errors = await errorsOf(updatePlantRequest, { params, body });

      expect(errors).toHaveProperty(['unknownProperty'], 'Unknown field');
    });
  });

  describe('getPlantByIdRequest', () => {
    const params = { id: randomPlantId() };

    it('should accept a valid UUID param without query or body', async () => {
      const error = await validate(getPlantByIdRequest, { params });

      expect(error).toBeUndefined();
    });

    it('should accept a slug as the id param', async () => {
      const error = await validate(getPlantByIdRequest, {
        params: { id: 'solanum-lycopersicum' }
      });

      expect(error).toBeUndefined();
    });

    it('should reject an empty id param', async () => {
      const errors = await errorsOf(getPlantByIdRequest, {
        params: { id: '' }
      });

      expect(errors).toHaveProperty(['id']);
    });

    it('should reject unknown query parameters', async () => {
      const query = { extraQuery: 'not-allowed' };

      const errors = await errorsOf(getPlantByIdRequest, { params, query });

      expect(errors).toHaveProperty(['extraQuery'], 'Unknown field');
    });

    it('should reject an unexpected body payload', async () => {
      const body = { unexpected: true };

      const errors = await errorsOf(getPlantByIdRequest, { params, body });

      expect(errors).toHaveProperty(['unexpected'], 'Unknown field');
    });
  });

  describe('deletePlantRequest', () => {
    const params = { id: randomPlantId() };

    it('should accept a valid UUID param without query or body', async () => {
      const error = await validate(deletePlantRequest, { params });

      expect(error).toBeUndefined();
    });

    it('should reject an invalid UUID param', async () => {
      const errors = await errorsOf(deletePlantRequest, {
        params: { id: 'not-a-uuid' }
      });

      expect(errors).toHaveProperty(['id']);
    });

    it('should reject unknown query parameters', async () => {
      const query = { extraQuery: 'not-allowed' };

      const errors = await errorsOf(deletePlantRequest, { params, query });

      expect(errors).toHaveProperty(['extraQuery'], 'Unknown field');
    });

    it('should reject an unexpected body payload', async () => {
      const body = { unexpected: true };

      const errors = await errorsOf(deletePlantRequest, { params, body });

      expect(errors).toHaveProperty(['unexpected'], 'Unknown field');
    });
  });

  describe('listPlantsRequest', () => {
    const UNKNOWN_FIELD = 'Unknown field';
    const TEXT_OPERATORS = ['eq', 'in', 'contains', 'startsWith', 'endsWith'];

    const listErrorsOf = (query: Record<string, unknown>) =>
      errorsOf(listPlantsRequest, { query });

    const listQueryOf = async (query: Record<string, unknown>) => {
      const { res } = buildResponse();
      const error = await runWithValidation(
        listPlantsRequest,
        buildRequest({ query }),
        res
      );
      expect(error).toBeUndefined();

      return getValidatedRequest(res, listPlantsRequest).query;
    };

    it.each<[string, string, string]>([
      ...['identity', 'lightType', 'rootSystem'].flatMap((field) =>
        TEXT_OPERATORS.map((operator): [string, string, string] => [
          field,
          operator,
          'tom'
        ])
      ),
      ['family', 'eq', random.uuid()],
      ['family', 'in', `${random.uuid()},${random.uuid()}`],
      ['lifeCycle', 'eq', 'annual'],
      ['lifeCycle', 'in', 'annual,biennial'],
      ['sowingMethod', 'eq', 'direct'],
      ['sowingMethod', 'in', 'direct,starter'],
      ['spacingCm', 'eq', '30'],
      ['soilPh', 'eq', '6.5'],
      ['soilAvailableDepthCm', 'eq', '20'],
      ['lightHoursMin', 'eq', '6'],
      ['sowingMonths', 'has', '3'],
      ['sowingMonths', 'hasAny', '3,4'],
      ['edible', 'eq', 'true'],
      ['toxic', 'eq', 'false']
    ])('should accept %s with %s', async (field, operator, value) => {
      const query = await listQueryOf({
        filter: { [field]: { [operator]: value } }
      });

      expect(query.filter).toHaveProperty([field, operator]);
    });

    it.each([['true'], ['false']])(
      'should accept filter[bookmarked][eq]=%s',
      async (value) => {
        const query = await listQueryOf({
          filter: { bookmarked: { eq: value } }
        });

        expect(query.filter).toHaveProperty(
          ['bookmarked', 'eq'],
          value === 'true'
        );
      }
    );

    it.each([
      ['family', 'contains'],
      ['spacingCm', 'lte'],
      ['lightHoursMin', 'gte'],
      ['soilAvailableDepthCm', 'lte'],
      ['aliases', 'has'],
      ['strategicBenefits', 'hasAny'],
      ['edible', 'in'],
      ['toxic', 'contains']
    ])('should reject %s with %s', async (field, operator) => {
      const errors = await listErrorsOf({
        filter: { [field]: { [operator]: 'x' } }
      });

      expect(Object.values(errors)).toEqual([UNKNOWN_FIELD]);
    });

    it.each([
      ['family', 'eq', 'not-a-uuid'],
      ['lifeCycle', 'eq', 'yearly'],
      ['sowingMethod', 'eq', 'seed'],
      ['soilPh', 'eq', 'abc'],
      ['sowingMonths', 'has', '13'],
      ['edible', 'eq', 'yes']
    ])('should reject %s.%s %j', async (field, operator, value) => {
      const errors = await listErrorsOf({
        filter: { [field]: { [operator]: value } }
      });

      expect(Object.keys(errors)).toEqual([`filter.${field}.${operator}`]);
    });

    it('should decode typed values', async () => {
      const query = await listQueryOf({
        filter: {
          lifeCycle: { in: 'annual,biennial' },
          spacingCm: { eq: '30' },
          sowingMonths: { hasAny: '3,4' }
        }
      });

      expect(query.filter).toEqual({
        lifeCycle: { in: ['annual', 'biennial'] },
        spacingCm: { eq: 30 },
        sowingMonths: { hasAny: [3, 4] }
      });
    });

    describe('filter by id', () => {
      const ONE_OPERATOR = 'Use one operator per field';
      const ids = (count: number): string[] =>
        Array.from({ length: count }, () => random.uuid());

      it('should accept one plant with eq', async () => {
        const [id] = ids(1);

        const query = await listQueryOf({ filter: { id: { eq: id } } });

        expect(query.filter).toEqual({ id: { eq: id } });
      });

      it.each([1, REQUEST_LIMITS.batchIds])(
        'should accept %i plants with in',
        async (count) => {
          const requested = ids(count);

          const query = await listQueryOf({
            filter: { id: { in: requested.join(',') } }
          });

          expect(query.filter?.id?.in).toEqual(requested);
        }
      );

      it.each([
        ['distinct plants', ids(REQUEST_LIMITS.batchIds + 1)],
        [
          'entries repeating one plant',
          Array.from({ length: REQUEST_LIMITS.batchIds + 1 }, () => ids(1)[0])
        ]
      ])('should reject more than the cap of %s', async (_label, requested) => {
        const errors = await listErrorsOf({
          filter: { id: { in: requested } }
        });

        expect(Object.keys(errors)).toEqual(['filter.id.in']);
      });

      it('should reject a list with no entry', async () => {
        const errors = await listErrorsOf({ filter: { id: { in: ' , ' } } });

        expect(Object.keys(errors)).toEqual(['filter.id.in']);
      });

      it('should report a malformed id at its index', async () => {
        const errors = await listErrorsOf({
          filter: { id: { in: `${random.uuid()},not-a-uuid` } }
        });

        expect(Object.keys(errors)).toEqual(['filter.id.in.1']);
      });

      it('should reject eq and in together', async () => {
        const [first, second] = ids(2);

        const errors = await listErrorsOf({
          filter: { id: { eq: first, in: second } }
        });

        expect(errors).toEqual({ 'filter.id': ONE_OPERATOR });
      });
    });

    describe('filter by anomaly', () => {
      it.each([
        ['a kebab-case slug', { eq: 'pulgones' }, { eq: 'pulgones' }],
        [
          'a UUID-shaped slug',
          { eq: '0a1b2c3d-1111-4222-8333-444455556666' },
          { eq: '0a1b2c3d-1111-4222-8333-444455556666' }
        ],
        [
          'a comma-separated list, trimmed and without blanks',
          { in: ' pulgones , ,mosca-blanca' },
          { in: ['pulgones', 'mosca-blanca'] }
        ],
        [
          'a repeated key',
          { in: ['pulgones', 'fusarium'] },
          { in: ['pulgones', 'fusarium'] }
        ]
      ])('accepts %s', async (_case, anomaly, expected) => {
        const query = await listQueryOf({ filter: { anomaly } });

        expect(query.filter).toEqual({ anomaly: expected });
      });

      it.each([
        ['a value that is not a slug', { eq: 'Not A Slug' }],
        ['an uppercase slug', { eq: 'PULGONES' }],
        ['a blank value', { eq: '' }],
        [
          'more slugs than allowed',
          {
            in: Array.from(
              { length: REQUEST_LIMITS.listItems + 1 },
              (_, index) => `anomaly-${index}`
            ).join(',')
          }
        ],
        ['two operators at once', { eq: 'pulgones', in: 'fusarium' }],
        ['an unknown operator', { ne: 'pulgones' }]
      ])('rejects %s at the anomaly filter', async (_case, anomaly) => {
        const errors = await listErrorsOf({ filter: { anomaly } });
        const paths = Object.keys(errors);

        expect(paths).not.toHaveLength(0);
        for (const path of paths) {
          expect(path).toMatch(/^filter\.anomaly(\.|$)/);
        }
      });
    });

    it.each(['name', 'scientificName'])('should sort by %s', async (key) => {
      const query = await listQueryOf({ sort: { [key]: 'asc' } });

      expect(query.sort).toEqual({ [key]: 'asc' });
    });

    it('should reject a stored path as sort key', async () => {
      const errors = await listErrorsOf({
        sort: { 'identity.name.primary': 'asc' }
      });

      expect(Object.values(errors)).toEqual([UNKNOWN_FIELD]);
    });
  });

  describe.each([
    ['listPlantsRequest', listPlantsRequest, {}],
    ['getPlantByIdRequest', getPlantByIdRequest, { id: randomPlantId() }]
  ] as const)('fields and include on %s', (_, schemas, params) => {
    const queryOf = async (query: Record<string, unknown>) => {
      const { res } = buildResponse();
      const error = await runWithValidation(
        schemas,
        buildRequest({ params, query }),
        res
      );
      expect(error).toBeUndefined();

      return getValidatedRequest(res, schemas).query;
    };

    it('should output the normalized fieldset', async () => {
      const query = await queryOf({
        fields: { plants: 'traits, identity,traits' }
      });

      expect(query.fields).toEqual(['identity', 'traits']);
    });

    it.each([
      ['a comma-separated string', 'family,family'],
      ['a repeated key', ['family', 'family']]
    ])('should output include=family from %s', async (_label, include) => {
      const query = await queryOf({ include });

      expect(query.include).toEqual(['family']);
    });

    it.each([
      [{ fields: { plants: 'identity,colour' } }, 'fields.plants'],
      [{ fields: { families: 'name' } }, 'fields.families'],
      [{ fields: 'identity' }, 'fields'],
      [{ include: 'seeds' }, 'include'],
      [{ foo: 'bar' }, 'foo']
    ])('should reject %j at %s', async (query, path) => {
      const errors = await errorsOf(schemas, { params, query });

      expect(errors).toHaveProperty([path]);
    });
  });
});

describe('Plant requestSchemas: thermal profile', () => {
  const params = { id: randomPlantId() };
  const thermalWith = (path: string, value: unknown) =>
    withPath(buildThermalBody(), path, value);
  const milestoneWith = (overrides: Record<string, unknown>) =>
    buildThermalBody({
      milestones: [buildThermalMilestoneBody(overrides)]
    });

  describe('on create', () => {
    it.each([
      ['a complete profile', buildThermalBody()],
      [
        'a profile without cut-off nor sources',
        withoutPath(withoutPath(buildThermalBody(), 'upperCutoff'), 'sources')
      ],
      ['a base temperature of -5', thermalWith('baseTemperature', -5)],
      ['a base temperature of 35', thermalWith('baseTemperature', 35)]
    ])('should accept %s', async (_case, thermal) => {
      const body = buildCreatePlantBodyWithThermal(thermal);

      expect(await validate(createPlantRequest, { body })).toBeUndefined();
    });

    it.each<[string, Record<string, unknown>, string]>([
      [
        'a base below -5',
        thermalWith('baseTemperature', -6),
        'phenology.thermal.baseTemperature'
      ],
      [
        'a base above 35',
        thermalWith('baseTemperature', 36),
        'phenology.thermal.baseTemperature'
      ],
      [
        'a cut-off above 50',
        thermalWith('upperCutoff', 51),
        'phenology.thermal.upperCutoff'
      ],
      [
        'a target of zero',
        milestoneWith({ targetGdd: 0 }),
        'phenology.thermal.milestones.0.targetGdd'
      ],
      [
        'a negative target',
        milestoneWith({ targetGdd: -1 }),
        'phenology.thermal.milestones.0.targetGdd'
      ],
      [
        'an empty milestone list',
        thermalWith('milestones', []),
        'phenology.thermal.milestones'
      ],
      [
        'more than three milestones',
        thermalWith('milestones', [
          buildThermalMilestoneBody({ milestone: 'flowering' }),
          buildThermalMilestoneBody({ milestone: 'harvest' }),
          buildThermalMilestoneBody({ milestone: 'maturity' }),
          buildThermalMilestoneBody({ milestone: 'harvest' })
        ]),
        'phenology.thermal.milestones'
      ],
      [
        'an unknown milestone',
        milestoneWith({ milestone: 'germination' }),
        'phenology.thermal.milestones.0.milestone'
      ],
      [
        'an unknown starting event',
        milestoneWith({ fromEvent: 'emergence' }),
        'phenology.thermal.milestones.0.fromEvent'
      ],
      [
        'a blank description',
        milestoneWith({ description: '   ' }),
        'phenology.thermal.milestones.0.description'
      ],
      [
        'a null description',
        milestoneWith({ description: null }),
        'phenology.thermal.milestones.0.description'
      ],
      [
        'a blank citation',
        thermalWith('sources', ['FAO 56', ' ']),
        'phenology.thermal.sources.1'
      ],
      [
        'a missing base temperature',
        withoutPath(buildThermalBody(), 'baseTemperature'),
        'phenology.thermal.baseTemperature'
      ],
      [
        'missing milestones',
        withoutPath(buildThermalBody(), 'milestones'),
        'phenology.thermal.milestones'
      ],
      [
        'an unknown key',
        thermalWith('unit', 'celsius'),
        'phenology.thermal.unit'
      ]
    ])('should reject %s', async (_case, thermal, path) => {
      const body = buildCreatePlantBodyWithThermal(thermal);

      const errors = await errorsOf(createPlantRequest, { body });

      expect(errors).toHaveProperty([path]);
    });

    it('should leave the cut-off rule and repeated names to the domain', async () => {
      const thermal = buildThermalBody({
        baseTemperature: 20,
        upperCutoff: 10,
        milestones: [buildThermalMilestoneBody(), buildThermalMilestoneBody()]
      });
      const body = buildCreatePlantBodyWithThermal(thermal);

      expect(await validate(createPlantRequest, { body })).toBeUndefined();
    });
  });

  describe('on update', () => {
    it.each([
      ['a complete profile', buildThermalBody()],
      ['a null profile', null],
      ['a null cut-off', { upperCutoff: null }],
      ['null sources', { sources: null }],
      ['an empty profile', {}]
    ])('should accept %s', async (_case, thermal) => {
      const body = buildThermalUpdateBody(thermal);

      expect(
        await validate(updatePlantRequest, { params, body })
      ).toBeUndefined();
    });

    it.each<[string, unknown, string]>([
      [
        'a null base temperature',
        { baseTemperature: null },
        'phenology.thermal.baseTemperature'
      ],
      ['null milestones', { milestones: null }, 'phenology.thermal.milestones'],
      [
        'a null description inside a milestone',
        { milestones: [buildThermalMilestoneBody({ description: null })] },
        'phenology.thermal.milestones.0.description'
      ]
    ])('should reject %s', async (_case, thermal, path) => {
      const body = buildThermalUpdateBody(thermal);

      const errors = await errorsOf(updatePlantRequest, { params, body });

      expect(errors).toHaveProperty([path]);
    });
  });

  describe('approximate milestones', () => {
    it.each([true, false])(
      'should accept a milestone marked approximate %s on create and update',
      async (approximate) => {
        const thermal = milestoneWith({ approximate });

        expect(
          await validate(createPlantRequest, {
            body: buildCreatePlantBodyWithThermal(thermal)
          })
        ).toBeUndefined();
        expect(
          await validate(updatePlantRequest, {
            params,
            body: buildThermalUpdateBody(thermal)
          })
        ).toBeUndefined();
      }
    );

    it.each(['yes', 1, null])(
      'should reject %p as the approximate flag',
      async (approximate) => {
        const errors = await errorsOf(createPlantRequest, {
          body: buildCreatePlantBodyWithThermal(milestoneWith({ approximate }))
        });

        expect(errors).toHaveProperty([
          'phenology.thermal.milestones.0.approximate'
        ]);
      }
    );
  });
});
