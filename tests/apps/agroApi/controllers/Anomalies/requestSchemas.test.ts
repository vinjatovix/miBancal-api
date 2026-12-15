import httpStatus from 'http-status';

import {
  createAnomalyRequest,
  getAnomalyByIdOrSlugRequest,
  listAnomaliesRequest,
  updateAnomalyRequest
} from '../../../../../src/apps/agroApi/controllers/Anomalies/requestSchemas.js';
import {
  getValidatedRequest,
  type RequestSchemas
} from '../../../../../src/apps/agroApi/middlewares/validateRequest.js';
import { HttpError } from '../../../../../src/shared/errors/index.js';
import { PestEmergenceMother } from '../../../../Contexts/Agro/Anomalies/domain/emergence/PestEmergenceMother.js';
import { AnomalyRemedyMother } from '../../../../Contexts/Agro/Anomalies/domain/mothers/AnomalyRemedyMother.js';
import { AnomalyScenarios } from '../../../../Contexts/Agro/Anomalies/domain/mothers/AnomalyScenarios.js';
import { InfectionCriteriaMother } from '../../../../Contexts/Agro/Anomalies/domain/weatherRisk/InfectionCriteriaMother.js';
import { RiskSeasonMother } from '../../../../Contexts/Agro/Anomalies/domain/weatherRisk/RiskSeasonMother.js';
import { SupportResourceBuilder } from '../../../../Contexts/Agro/shared/domain/supportResource/SupportResourceBuilder.js';
import { random } from '../../../../Contexts/shared/fixtures/random.js';
import {
  buildRequest,
  buildResponse,
  runWithValidation
} from '../../shared/fixtures/httpFakes.js';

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

describe('Anomaly requestSchemas', () => {
  describe('createAnomalyRequest', () => {
    it('should accept a valid kebab-case slug', async () => {
      const body = AnomalyScenarios.createDtoBase();

      const error = await validate(createAnomalyRequest, { body });

      expect(error).toBeUndefined();
    });

    it('should reject a slug that has the shape of a UUID', async () => {
      const body = AnomalyScenarios.createDtoBase({ slug: random.uuid() });

      const errors = await errorsOf(createAnomalyRequest, { body });

      expect(errors).toHaveProperty('slug');
    });

    it('should reject a category outside the allowed set', async () => {
      const body = AnomalyScenarios.createDtoBase({
        category: 'weed' as never
      });

      const errors = await errorsOf(createAnomalyRequest, { body });

      expect(errors).toHaveProperty('category');
    });

    it.each(['pest', 'disease', 'disorder'] as const)(
      'should accept a valid category (%s)',
      async (category) => {
        const body = AnomalyScenarios.createDtoBase({ category });

        const error = await validate(createAnomalyRequest, { body });

        expect(error).toBeUndefined();
      }
    );

    it('should accept optional resources and confusedWith', async () => {
      const body = AnomalyScenarios.createDtoBase({
        resources: [
          {
            type: 'image',
            url: 'https://example.org/oidio.jpg',
            title: 'Oidio'
          }
        ],
        confusedWith: ['mildiu']
      });

      const error = await validate(createAnomalyRequest, { body });

      expect(error).toBeUndefined();
    });

    it('should reject a resource with an unrecognised type', async () => {
      const body = AnomalyScenarios.createDtoBase({
        resources: [
          { type: 'audio', url: 'https://example.org/a.mp3' }
        ] as never
      });

      const errors = await errorsOf(createAnomalyRequest, { body });

      expect(errors).toHaveProperty(['resources.0.type']);
    });

    it('should reject a resource without a url', async () => {
      const body = AnomalyScenarios.createDtoBase({
        resources: [{ type: 'image' }] as never
      });

      const errors = await errorsOf(createAnomalyRequest, { body });

      expect(errors).toHaveProperty(['resources.0.url']);
    });

    it('should reject a resource with an oversized title', async () => {
      const body = AnomalyScenarios.createDtoBase({
        resources: [
          {
            type: 'image',
            url: 'https://example.org/a.jpg',
            title: 'x'.repeat(201)
          }
        ]
      });

      const errors = await errorsOf(createAnomalyRequest, { body });

      expect(errors).toHaveProperty(['resources.0.title']);
    });

    it('should reject a confusedWith slug that is not kebab-case', async () => {
      const body = AnomalyScenarios.createDtoBase({
        confusedWith: ['Not Kebab']
      });

      const errors = await errorsOf(createAnomalyRequest, { body });

      expect(errors).toHaveProperty(['confusedWith.0']);
    });
  });

  describe('updateAnomalyRequest', () => {
    const params = { idOrSlug: 'pulgon' };

    it('should accept null to clear resources and confusedWith', async () => {
      const error = await validate(updateAnomalyRequest, {
        params,
        body: { resources: null, confusedWith: null }
      });

      expect(error).toBeUndefined();
    });

    it('should reject a malformed resource on update', async () => {
      const errors = await errorsOf(updateAnomalyRequest, {
        params,
        body: { resources: [{ type: 'image' }] }
      });

      expect(errors).toHaveProperty(['resources.0.url']);
    });
  });

  describe('remedies in the create and update bodies', () => {
    const params = { idOrSlug: 'mildiu' };
    const { of: remedy } = AnomalyRemedyMother;

    const createWith = (remedies: unknown) => ({
      body: { ...AnomalyScenarios.createDtoBase(), remedies }
    });
    const updateWith = (remedies: unknown) => ({
      params,
      body: { remedies }
    });

    it.each([
      ['create', createAnomalyRequest, createWith],
      ['update', updateAnomalyRequest, updateWith]
    ] as const)(
      'should accept remedies with and without purposes on %s',
      async (_operation, schemas, partsWith) => {
        const error = await validate(
          schemas,
          partsWith([
            remedy('caldo-bordeles', ['curative', 'preventive']),
            remedy('cola-caballo')
          ])
        );

        expect(error).toBeUndefined();
      }
    );

    it.each([
      ['create', createAnomalyRequest, createWith],
      ['update', updateAnomalyRequest, updateWith]
    ] as const)(
      'should accept a remedy with its resources on %s',
      async (_operation, schemas, partsWith) => {
        const error = await validate(
          schemas,
          partsWith([
            AnomalyRemedyMother.withResources('caolin', [
              SupportResourceBuilder.article(),
              SupportResourceBuilder.bare('video')
            ])
          ])
        );

        expect(error).toBeUndefined();
      }
    );

    it.each([
      {
        label: 'an input that is not kebab-case',
        remedies: [remedy('Caldo bordelés')],
        path: 'remedies.0.input'
      },
      {
        label: 'a UUID-shaped input',
        remedies: [remedy(random.uuid())],
        path: 'remedies.0.input'
      },
      {
        label: 'an unknown purpose',
        remedies: [
          { input: 'caldo-bordeles', purposes: ['curative', 'repellent'] }
        ],
        path: 'remedies.0.purposes.1'
      },
      {
        label: 'null purposes',
        remedies: [{ input: 'caldo-bordeles', purposes: null }],
        path: 'remedies.0.purposes'
      },
      {
        label: 'a resource without a url',
        remedies: [{ input: 'caolin', resources: [{ type: 'article' }] }],
        path: 'remedies.0.resources.0.url'
      },
      {
        label: 'null resources',
        remedies: [{ input: 'caolin', resources: null }],
        path: 'remedies.0.resources'
      },
      {
        label: 'an unknown key in an item',
        remedies: [{ input: 'caldo-bordeles', dosage: '10 ml' }],
        path: 'remedies.0.dosage'
      },
      {
        label: 'more than 200 remedies',
        remedies: Array.from({ length: 201 }, (_, index) =>
          remedy(`input-${index}`)
        ),
        path: 'remedies'
      }
    ])('should reject $label at $path', async ({ remedies, path }) => {
      const createErrors = await errorsOf(
        createAnomalyRequest,
        createWith(remedies)
      );
      const updateErrors = await errorsOf(
        updateAnomalyRequest,
        updateWith(remedies)
      );

      expect(createErrors).toHaveProperty([path]);
      expect(updateErrors).toHaveProperty([path]);
    });

    it('should accept null to clear remedies on update', async () => {
      expect(
        await validate(updateAnomalyRequest, updateWith(null))
      ).toBeUndefined();
    });

    it('should reject null remedies on create', async () => {
      const errors = await errorsOf(createAnomalyRequest, createWith(null));

      expect(errors).toHaveProperty(['remedies']);
    });
  });

  describe('include on the anomaly reads', () => {
    const reads = [
      {
        read: 'detail',
        schemas: getAnomalyByIdOrSlugRequest,
        params: { idOrSlug: 'mildiu' }
      },
      { read: 'listing', schemas: listAnomaliesRequest, params: {} }
    ];

    it.each(reads)(
      'should accept include=remedies on the $read',
      async ({ schemas, params }) => {
        const error = await validate(schemas, {
          params,
          query: { include: 'remedies' }
        });

        expect(error).toBeUndefined();
      }
    );

    it.each(['family', '', 'remedies,family'])(
      'should reject include=%j on both reads',
      async (include) => {
        for (const { schemas, params } of reads) {
          const errors = await errorsOf(schemas, {
            params,
            query: { include }
          });

          expect(errors).toHaveProperty(['include']);
        }
      }
    );
  });

  describe('filter[remedy] on the listing', () => {
    const listQueryOf = async (query: NonNullable<RequestParts>['query']) => {
      const { res } = buildResponse();
      const error = await runWithValidation(
        listAnomaliesRequest,
        buildRequest({ query }),
        res
      );
      expect(error).toBeUndefined();

      return getValidatedRequest(res, listAnomaliesRequest).query;
    };

    it.each([
      ['a linked input', 'caldo-bordeles'],
      ['a well-formed slug that names no input', 'no-such-input']
    ])('should accept eq with %s', async (_case, slug) => {
      const query = await listQueryOf({ filter: { remedy: { eq: slug } } });

      expect(query.filter?.remedy).toStrictEqual({ eq: slug });
    });

    it('should accept in with several slugs', async () => {
      const query = await listQueryOf({
        filter: { remedy: { in: 'caldo-bordeles,jabon-potasico' } }
      });

      expect(query.filter?.remedy).toStrictEqual({
        in: ['caldo-bordeles', 'jabon-potasico']
      });
    });

    it('should reject both operators together', async () => {
      const errors = await errorsOf(listAnomaliesRequest, {
        query: {
          filter: {
            remedy: { eq: 'caldo-bordeles', in: 'jabon-potasico' }
          }
        }
      });

      expect(errors).toHaveProperty(['filter.remedy']);
    });

    it('should reject an input name instead of a slug in eq', async () => {
      const errors = await errorsOf(listAnomaliesRequest, {
        query: { filter: { remedy: { eq: 'Caldo bordelés' } } }
      });

      expect(errors).toHaveProperty(['filter.remedy.eq']);
    });

    it('should reject an input name instead of a slug at its index in in', async () => {
      const errors = await errorsOf(listAnomaliesRequest, {
        query: { filter: { remedy: { in: 'caldo-bordeles,Jabón potásico' } } }
      });

      expect(errors).toHaveProperty(['filter.remedy.in.1']);
    });
  });

  describe('emergence in the create and update bodies', () => {
    const { complete, startAt, endAt, closedFlight } = PestEmergenceMother;

    const createErrors = (emergence: unknown) =>
      errorsOf(createAnomalyRequest, {
        body: { ...AnomalyScenarios.createDtoBase(), emergence }
      });

    const updateParts = (emergence: unknown): RequestParts => ({
      params: { idOrSlug: 'mosca' },
      body: { emergence }
    });

    const updateErrors = (emergence: unknown) =>
      errorsOf(updateAnomalyRequest, updateParts(emergence));

    it('should accept a complete model on create', async () => {
      const body = AnomalyScenarios.createDtoBase({
        emergence: PestEmergenceMother.withAllPoints()
      });

      const error = await validate(createAnomalyRequest, { body });

      expect(error).toBeUndefined();
    });

    it('should reject null on create', async () => {
      expect(await createErrors(null)).toHaveProperty(['emergence']);
    });

    it('should reject an unknown key inside the model', async () => {
      const errors = await createErrors({ ...complete(), halfLife: 3 });

      expect(Object.keys(errors).join()).toContain('emergence');
    });

    it.each(['baseTemperature', 'countFrom', 'flights'] as const)(
      'should require %s on create',
      async (field) => {
        const { [field]: _omitted, ...incomplete } = complete();

        expect(await createErrors(incomplete)).toHaveProperty([
          `emergence.${field}`
        ]);
      }
    );

    it.each([
      ['a null model', null],
      ['a null cut-off', { upperCutoff: null }],
      ['null sources', { sources: null }],
      ['an empty object', {}],
      ['only flights', { flights: [closedFlight()] }]
    ])('should accept %s on update', async (_case, emergence) => {
      const error = await validate(
        updateAnomalyRequest,
        updateParts(emergence)
      );

      expect(error).toBeUndefined();
    });

    it.each(['baseTemperature', 'countFrom', 'flights'])(
      'should reject null %s on update',
      async (field) => {
        expect(await updateErrors({ [field]: null })).toHaveProperty([
          `emergence.${field}`
        ]);
      }
    );

    it('should reject an unknown key inside the update', async () => {
      const errors = await updateErrors({ halfLife: 3 });

      expect(Object.keys(errors).join()).toContain('emergence');
    });

    it.each([
      [{ month: 0, day: 1 }, 'month'],
      [{ month: 13, day: 1 }, 'month'],
      [{ month: 1.5, day: 1 }, 'month'],
      [{ month: 1, day: 0 }, 'day'],
      [{ month: 1, day: 32 }, 'day'],
      [{ month: 1, day: 1.5 }, 'day']
    ])('should reject the count-from day %p', async (countFrom, key) => {
      expect(await updateErrors({ countFrom })).toHaveProperty([
        `emergence.countFrom.${key}`
      ]);
    });

    it.each([
      ['no flight', 0],
      ['six flights', 6]
    ])('should reject %s', async (_case, count) => {
      const flights = Array.from({ length: count }, () => closedFlight());

      expect(await updateErrors({ flights })).toHaveProperty([
        'emergence.flights'
      ]);
    });

    it.each([
      ['no threshold', []],
      ['four thresholds', [startAt(), startAt(), startAt(), startAt()]]
    ])('should reject a flight with %s', async (_case, thresholds) => {
      expect(
        await updateErrors({ flights: [closedFlight(), { thresholds }] })
      ).toHaveProperty(['emergence.flights.1.thresholds']);
    });

    it('should reject the former list of thresholds as an unknown key', async () => {
      expect(
        await updateErrors({ thresholds: [startAt(), endAt(560)] })
      ).toHaveProperty(['emergence.thresholds']);
    });

    it('should reject the former list of thresholds on create even beside valid flights', async () => {
      expect(
        await createErrors({
          ...complete(),
          thresholds: [startAt(), endAt(560)]
        })
      ).toHaveProperty(['emergence.thresholds']);
    });

    it.each([
      ['point', { point: 'middle' }],
      ['degreeDays', { degreeDays: 0 }],
      ['degreeDays', { degreeDays: '260' }],
      ['approximate', { approximate: 'yes' }],
      ['description', { description: '  ' }],
      ['description', { description: 'a'.repeat(2001) }]
    ])('should reject a threshold with a wrong %s', async (key, override) => {
      const flights = [{ thresholds: [{ ...startAt(), ...override }] }];

      expect(await updateErrors({ flights })).toHaveProperty([
        `emergence.flights.0.thresholds.0.${key}`
      ]);
    });

    it('should accept emergence among the selected fields', async () => {
      const error = await validate(listAnomaliesRequest, {
        query: { fields: { anomalies: 'emergence' } }
      });

      expect(error).toBeUndefined();
    });
  });

  describe('risk season and infection criteria in the create and update bodies', () => {
    const season = RiskSeasonMother.summer();
    const criteria = InfectionCriteriaMother.hutton();

    const createBody = (blocks: Record<string, unknown>) => ({
      body: {
        ...AnomalyScenarios.createDtoBase({ category: 'disease' }),
        ...blocks
      }
    });

    const createErrors = (blocks: Record<string, unknown>) =>
      errorsOf(createAnomalyRequest, createBody(blocks));

    const updateParts = (blocks: Record<string, unknown>): RequestParts => ({
      params: { idOrSlug: 'mildiu' },
      body: blocks
    });

    const updateErrors = (blocks: Record<string, unknown>) =>
      errorsOf(updateAnomalyRequest, updateParts(blocks));

    it('should accept both blocks on create', async () => {
      const error = await validate(
        createAnomalyRequest,
        createBody({
          riskSeason: RiskSeasonMother.approximate(),
          infectionCriteria: InfectionCriteriaMother.withPrecipitation(2)
        })
      );

      expect(error).toBeUndefined();
    });

    it.each(['riskSeason', 'infectionCriteria'])(
      'should reject null %s on create',
      async (block) => {
        expect(await createErrors({ [block]: null })).toHaveProperty([block]);
      }
    );

    it('should leave repeated months to the domain', async () => {
      const error = await validate(
        createAnomalyRequest,
        createBody({ riskSeason: { ...season, months: [5, 5] } })
      );

      expect(error).toBeUndefined();
    });

    it.each([
      ['riskSeason.months', { riskSeason: { ...season, months: [] } }],
      [
        'riskSeason.months',
        {
          riskSeason: {
            ...season,
            months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 1]
          }
        }
      ],
      ['riskSeason.months.1', { riskSeason: { ...season, months: [4, 13] } }],
      ['riskSeason.months.0', { riskSeason: { ...season, months: [4.5] } }],
      [
        'riskSeason.meanTemperature.min',
        { riskSeason: { ...season, meanTemperature: { min: -5.1, max: 9 } } }
      ],
      [
        'riskSeason.meanTemperature.max',
        { riskSeason: { ...season, meanTemperature: { min: 1, max: 50.1 } } }
      ],
      [
        'infectionCriteria.minimumTemperature',
        { infectionCriteria: { ...criteria, minimumTemperature: 51 } }
      ],
      [
        'infectionCriteria.humidHours',
        { infectionCriteria: { ...criteria, humidHours: 25 } }
      ],
      [
        'infectionCriteria.humidHours',
        { infectionCriteria: { ...criteria, humidHours: 6.5 } }
      ],
      [
        'infectionCriteria.consecutiveDays',
        { infectionCriteria: { ...criteria, consecutiveDays: 4 } }
      ],
      [
        'infectionCriteria.minimumPrecipitation',
        { infectionCriteria: { ...criteria, minimumPrecipitation: 0 } }
      ],
      [
        'infectionCriteria.minimumPrecipitation',
        { infectionCriteria: { ...criteria, minimumPrecipitation: 100.1 } }
      ],
      [
        'infectionCriteria.sources.0',
        { infectionCriteria: { ...criteria, sources: ['  '] } }
      ]
    ])('should reject a wrong %s', async (path, blocks) => {
      expect(await createErrors(blocks)).toHaveProperty([path]);
    });

    it.each([[{ min: 12 }], [{ max: 30 }], [{}]])(
      'should leave the band %j to the domain in both blocks, on create and on update',
      async (band) => {
        const blocks = {
          riskSeason: { ...season, meanTemperature: band },
          infectionCriteria: { ...criteria, meanTemperature: band }
        };

        expect(
          await validate(createAnomalyRequest, createBody(blocks))
        ).toBeUndefined();
        expect(
          await validate(updateAnomalyRequest, updateParts(blocks))
        ).toBeUndefined();
      }
    );

    it.each([
      ['riskSeason.meanTemperature.max', { min: 12, max: null }],
      ['riskSeason.meanTemperature.min', { min: 60 }]
    ])('should reject a band bound at %s', async (path, band) => {
      expect(
        await createErrors({ riskSeason: { ...season, meanTemperature: band } })
      ).toHaveProperty([path]);
      expect(
        await updateErrors({ riskSeason: { meanTemperature: band } })
      ).toHaveProperty([path]);
    });

    it('should accept infection criteria without humid hours on create', async () => {
      const error = await validate(
        createAnomalyRequest,
        createBody({ infectionCriteria: InfectionCriteriaMother.rainOnly() })
      );

      expect(error).toBeUndefined();
    });

    it('should reject null humid hours on create', async () => {
      expect(
        await createErrors({
          infectionCriteria: { ...criteria, humidHours: null }
        })
      ).toHaveProperty(['infectionCriteria.humidHours']);
    });

    it.each([0, 25])(
      'should reject %d humid hours on create and on update',
      async (hours) => {
        expect(
          await createErrors({
            infectionCriteria: { ...criteria, humidHours: hours }
          })
        ).toHaveProperty(['infectionCriteria.humidHours']);
        expect(
          await updateErrors({ infectionCriteria: { humidHours: hours } })
        ).toHaveProperty(['infectionCriteria.humidHours']);
      }
    );

    it.each([
      ['months', 'riskSeason'],
      ['meanTemperature', 'riskSeason'],
      ['consecutiveDays', 'infectionCriteria']
    ] as const)('should require %s of %s on create', async (field, block) => {
      const full: Record<string, unknown> =
        block === 'riskSeason' ? { ...season } : { ...criteria };
      delete full[field];

      expect(await createErrors({ [block]: full })).toHaveProperty([
        `${block}.${field}`
      ]);
    });

    it.each([
      ['the season', { riskSeason: { ...season, rain: 3 } }],
      [
        'the season band',
        {
          riskSeason: {
            ...season,
            meanTemperature: { min: 1, max: 2, mean: 3 }
          }
        }
      ],
      ['the criteria', { infectionCriteria: { ...criteria, wetLeaves: 6 } }]
    ])('should reject an unknown key inside %s', async (_case, blocks) => {
      const errors = await createErrors(blocks);

      expect(Object.keys(errors).join()).toMatch(
        /riskSeason|infectionCriteria/
      );
    });

    it('should reject the former favourable conditions as an unknown key', async () => {
      expect(
        Object.keys(
          await createErrors({ favourableConditions: { consecutiveDays: 2 } })
        ).join()
      ).toContain('favourableConditions');
      expect(
        Object.keys(await updateErrors({ favourableConditions: null })).join()
      ).toContain('favourableConditions');
    });

    it.each([
      ['null blocks', { riskSeason: null, infectionCriteria: null }],
      ['empty objects', { riskSeason: {}, infectionCriteria: {} }],
      ['new months only', { riskSeason: { months: [3, 4] } }],
      [
        'nullable season keys',
        { riskSeason: { approximate: null, sources: null } }
      ],
      [
        'nullable criteria keys',
        {
          infectionCriteria: {
            minimumTemperature: null,
            meanTemperature: null,
            humidHours: null,
            minimumPrecipitation: null,
            approximate: null,
            sources: null
          }
        }
      ]
    ])('should accept %s on update', async (_case, blocks) => {
      const error = await validate(updateAnomalyRequest, updateParts(blocks));

      expect(error).toBeUndefined();
    });

    it.each([
      ['riskSeason', 'months'],
      ['riskSeason', 'meanTemperature'],
      ['infectionCriteria', 'consecutiveDays']
    ])('should reject null %s.%s on update', async (block, field) => {
      expect(await updateErrors({ [block]: { [field]: null } })).toHaveProperty(
        [`${block}.${field}`]
      );
    });

    it('should accept both blocks among the selected fields', async () => {
      const error = await validate(listAnomaliesRequest, {
        query: { fields: { anomalies: 'riskSeason,infectionCriteria' } }
      });

      expect(error).toBeUndefined();
    });
  });
});
