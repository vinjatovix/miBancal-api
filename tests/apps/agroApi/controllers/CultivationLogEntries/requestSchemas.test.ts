import {
  encodeLogCursor,
  type LogCursor
} from '../../../../../src/apps/agroApi/controllers/CultivationLogEntries/logCursor.js';
import {
  deleteCultivationLogEntryRequest,
  getCultivationLogEntryByIdRequest,
  listCultivationLogEntriesRequest,
  previewEntryDeletionRequest,
  recordCultivationLogEntryRequest
} from '../../../../../src/apps/agroApi/controllers/CultivationLogEntries/requestSchemas.js';
import {
  getValidatedRequest,
  type RequestSchemas
} from '../../../../../src/apps/agroApi/middlewares/validateRequest.js';
import { randomBedId } from '../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import { randomCultivationLogEntryId } from '../../../../../src/Contexts/Agro/CultivationLogs/domain/CultivationLogEntryId.js';
import { CULTIVATION_LOG_TYPES } from '../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/types/index.js';
import { LOG_NOTES_MAX_LENGTH } from '../../../../../src/Contexts/Agro/CultivationLogs/domain/value-objects/ReportedWork.js';
import { randomPlantInstanceId } from '../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import { HttpError } from '../../../../../src/shared/errors/index.js';
import {
  CultivationLogEntryMother,
  type DetailLevel,
  type EntryKind
} from '../../../../Contexts/Agro/CultivationLogs/domain/mothers/CultivationLogEntryMother.js';
import {
  buildRequest,
  buildResponse,
  runWithValidation
} from '../../shared/fixtures/httpFakes.js';

type RequestParts = Parameters<typeof buildRequest>[0];
type Fields = Record<string, unknown>;

const BED_WATERING = { type: 'watering', scope: 'bed' } as const;
const SET_WATERING = { type: 'watering', scope: 'crops' } as const;
const BED_HARVEST = { type: 'harvest', scope: 'bed' } as const;

const validate = async (
  schemas: RequestSchemas,
  parts: RequestParts
): Promise<unknown> =>
  runWithValidation(schemas, buildRequest(parts), buildResponse().res);

const refusedFields = async (
  schemas: RequestSchemas,
  parts: RequestParts
): Promise<string[]> => {
  const error = await validate(schemas, parts);

  expect(error).toBeInstanceOf(HttpError);
  expect((error as HttpError).statusCode).toBe(400);

  return Object.keys((error as HttpError).errors ?? {});
};

const bodyOf = (
  kind: EntryKind,
  overrides: Fields = {},
  level: DetailLevel = 'full'
): Fields => {
  const {
    userId: _owner,
    recordedBy: _author,
    ...body
  } = CultivationLogEntryMother.input(kind, {}, level);

  return { ...body, ...overrides };
};

const withDetails = (kind: EntryKind, details: Fields): Fields =>
  bodyOf(kind, {
    details: { ...CultivationLogEntryMother.detailsOf(kind.type), ...details }
  });

const without = (fields: Fields, name: string): Fields =>
  Object.fromEntries(Object.entries(fields).filter(([key]) => key !== name));

const refusedInBody = (body: Fields): Promise<string[]> =>
  refusedFields(recordCultivationLogEntryRequest, { body });

const refusedInQuery = (query: Fields): Promise<string[]> =>
  refusedFields(listCultivationLogEntriesRequest, { query });

const parsedQuery = async (query: Fields) => {
  const { res } = buildResponse();

  await expect(
    runWithValidation(
      listCultivationLogEntriesRequest,
      buildRequest({ query }),
      res
    )
  ).resolves.toBeUndefined();

  return getValidatedRequest(res, listCultivationLogEntriesRequest).query;
};

describe('cultivation log request schemas', () => {
  describe('recording', () => {
    it.each(['bed', 'instance'] as const)(
      'refuses a handover with scope %s, which nobody can record',
      async (scope) => {
        expect(
          await refusedInBody(bodyOf({ type: 'handover', scope }))
        ).toEqual(['type']);
      }
    );

    it.each(CultivationLogEntryMother.AUTOMATIC_KINDS)(
      'refuses a $type, which only the application writes',
      async (kind) => {
        expect(await refusedInBody(bodyOf(kind))).toEqual(['type']);
      }
    );

    it.each([
      ['mulching', 'material'],
      ['soilPreparation', 'method']
    ] as const)(
      'refuses a %s whose %s is out of the list',
      async (type, key) => {
        const body = withDetails({ type, scope: 'bed' }, { [key]: 'gravel' });

        expect(await refusedInBody(body)).toEqual([`details.${key}`]);
      }
    );

    it.each(['mulching', 'soilPreparation'] as const)(
      'refuses a detail that %s does not define',
      async (type) => {
        const body = withDetails({ type, scope: 'bed' }, { depthCm: 5 });

        expect(await refusedInBody(body)).toEqual(['details.depthCm']);
      }
    );

    it.each(['mulching', 'soilPreparation'] as const)(
      'refuses the empty details of a %s',
      async (type) => {
        const body = bodyOf({ type, scope: 'bed' }, { details: {} });

        expect(await refusedInBody(body)).toEqual(['details']);
      }
    );

    it.each(['weeding', 'staking'] as const)(
      'refuses any details of a %s',
      async (type) => {
        const body = bodyOf(
          { type, scope: 'bed' },
          { details: { material: 'straw' } }
        );

        expect(await refusedInBody(body)).toEqual(['details']);
      }
    );

    it.each(CultivationLogEntryMother.REPORTABLE_KINDS)(
      'accepts a $type with scope $scope, with every field and with the fewest',
      async (kind) => {
        for (const level of ['full', 'minimum'] as const) {
          await expect(
            validate(recordCultivationLogEntryRequest, {
              body: bodyOf(kind, {}, level)
            })
          ).resolves.toBeUndefined();
        }
      }
    );

    it.each([
      ['fertilization', 'instance', 'product'],
      ['fertilization', 'instance', 'method'],
      ['treatment', 'instance', 'target'],
      ['treatment', 'instance', 'product'],
      ['transplant', 'instance', 'fromBedId'],
      ['transplant', 'instance', 'toBedId'],
      ['recovery', 'instance', 'anomalySlug']
    ] as const)(
      'refuses a %s with scope %s that lacks the detail %s',
      async (type, scope, key) => {
        const body = bodyOf(
          { type, scope },
          {
            details: without(CultivationLogEntryMother.detailsOf(type), key)
          }
        );

        expect(await refusedInBody(body)).toEqual([`details.${key}`]);
      }
    );

    it.each(['fertilization', 'treatment', 'transplant', 'recovery'] as const)(
      'refuses a %s without details',
      async (type) => {
        const body = without(bodyOf({ type, scope: 'instance' }), 'details');

        expect(await refusedInBody(body)).toEqual(['details']);
      }
    );

    const oneKindPerType = CultivationLogEntryMother.REPORTABLE_KINDS.filter(
      ({ scope }) => scope === 'instance'
    );

    it.each(oneKindPerType)(
      'takes the crops of a $type in the order sent',
      async ({ type }) => {
        const plantInstanceIds = [
          randomPlantInstanceId(),
          randomPlantInstanceId(),
          randomPlantInstanceId()
        ].reverse();
        const { res } = buildResponse();

        await expect(
          runWithValidation(
            recordCultivationLogEntryRequest,
            buildRequest({
              body: {
                ...without(
                  bodyOf({ type, scope: 'instance' }),
                  'plantInstanceId'
                ),
                scope: 'crops',
                bedId: randomBedId(),
                plantInstanceIds
              }
            }),
            res
          )
        ).resolves.toBeUndefined();

        expect(
          getValidatedRequest(res, recordCultivationLogEntryRequest).body
        ).toMatchObject({ plantInstanceIds });
      }
    );

    it.each([
      ['a text', randomPlantInstanceId(), 'plantInstanceIds'],
      ['null', null, 'plantInstanceIds'],
      [
        'a list with an item that is not a UUID',
        [randomPlantInstanceId(), 'nope'],
        'plantInstanceIds.1'
      ]
    ])(
      'refuses %s as the crops of a set',
      async (_label, plantInstanceIds, key) => {
        expect(
          await refusedInBody(bodyOf(SET_WATERING, { plantInstanceIds }))
        ).toEqual([key]);
      }
    );

    it('refuses a detail that belongs to another type', async () => {
      const body = withDetails(BED_WATERING, { yieldGrams: 3 });

      expect(await refusedInBody(body)).toEqual(['details.yieldGrams']);
    });

    it.each(['userId', 'recordedBy', 'permission', 'recordedAt', 'color'])(
      'refuses the unknown field %s',
      async (field) => {
        expect(
          await refusedInBody(bodyOf(BED_WATERING, { [field]: 'x' }))
        ).toEqual([field]);
      }
    );

    it.each(['notes', 'plantId', 'bedId', 'plantInstanceId', 'details'])(
      'refuses an explicit null for %s',
      async (field) => {
        expect(
          await refusedInBody(bodyOf(BED_HARVEST, { [field]: null }))
        ).toEqual([field]);
      }
    );

    it('refuses an explicit null for an optional detail', async () => {
      const body = withDetails(BED_WATERING, { amountLiters: null });

      expect(await refusedInBody(body)).toEqual(['details.amountLiters']);
    });

    it.each(['id', 'bedId', 'plantInstanceId', 'plantId'])(
      'refuses a text that is not a UUID at %s',
      async (field) => {
        expect(
          await refusedInBody(bodyOf(BED_HARVEST, { [field]: 'nope' }))
        ).toEqual([field]);
      }
    );

    it.each([
      ['scope', 'garden'],
      ['type', 'sowing'],
      ['type', 'seedlingPlanting'],
      ['date', '2026-02-30'],
      ['date', '2026-12-10T08:00:00Z']
    ])('refuses %s %s', async (field, value) => {
      expect(
        await refusedInBody(bodyOf(BED_WATERING, { [field]: value }))
      ).toEqual([field]);
    });

    it.each([
      ['an amount of zero', withDetails(BED_WATERING, { amountLiters: 0 })],
      [
        'notes over the limit',
        bodyOf(BED_WATERING, { notes: 'x'.repeat(LOG_NOTES_MAX_LENGTH + 1) })
      ],
      [
        'a bed harvest that names no species',
        without(bodyOf(BED_HARVEST), 'plantId')
      ],
      [
        'a bed entry that also names a crop',
        bodyOf(BED_WATERING, { plantInstanceId: randomPlantInstanceId() })
      ],
      ['a set without crops', bodyOf(SET_WATERING, { plantInstanceIds: [] })],
      [
        'a set of 1001 crops',
        bodyOf(SET_WATERING, {
          plantInstanceIds: Array.from({ length: 1001 }, () =>
            randomPlantInstanceId()
          )
        })
      ],
      [
        'a set that repeats a crop',
        bodyOf(SET_WATERING, {
          plantInstanceIds: new Array<string>(2).fill(randomPlantInstanceId())
        })
      ]
    ])('leaves %s to the domain', async (_label, body) => {
      await expect(
        validate(recordCultivationLogEntryRequest, { body })
      ).resolves.toBeUndefined();
    });
  });

  describe('listing', () => {
    const cursorOf = (direction: LogCursor['direction']): LogCursor => ({
      ...CultivationLogEntryMother.forBed().position,
      direction
    });

    it('gives the default page size and nothing else when nothing is asked', async () => {
      expect(await parsedQuery({})).toEqual({ pagination: { limit: 25 } });
    });

    it('refuses a body', async () => {
      expect(
        await refusedFields(listCultivationLogEntriesRequest, {
          body: { notes: 'x' }
        })
      ).toEqual(['notes']);
    });

    it.each(['asc', 'desc'])('accepts the day sorted %s', async (date) => {
      expect(await parsedQuery({ sort: { date } })).toMatchObject({
        sort: { date }
      });
    });

    it.each(['recordedAt', 'id', 'type'])(
      'refuses to sort by %s',
      async (key) => {
        expect(await refusedInQuery({ sort: { [key]: 'asc' } })).toEqual([
          `sort.${key}`
        ]);
      }
    );

    it.each([
      ['page', '2'],
      ['limit', '0'],
      ['limit', '101'],
      ['limit', '2.5'],
      ['cursor', 'not-a-cursor']
    ])('refuses pagination %s %s', async (key, value) => {
      expect(await refusedInQuery({ pagination: { [key]: value } })).toEqual([
        `pagination.${key}`
      ]);
    });

    it.each([
      ['desc', undefined],
      ['desc', { date: 'desc' }],
      ['asc', { date: 'asc' }]
    ] as const)(
      'accepts a cursor given newest or oldest first (%s) with the sort %j',
      async (direction, sort) => {
        const cursor = cursorOf(direction);

        const query = await parsedQuery({
          ...(sort && { sort }),
          pagination: { cursor: encodeLogCursor(cursor) }
        });

        expect(query.pagination).toEqual({ limit: 25, cursor });
      }
    );

    it.each([
      ['asc', undefined],
      ['asc', { date: 'desc' }],
      ['desc', { date: 'asc' }]
    ] as const)(
      'refuses a cursor of direction %s with the sort %j',
      async (direction, sort) => {
        const refused = await refusedInQuery({
          ...(sort && { sort }),
          pagination: { cursor: encodeLogCursor(cursorOf(direction)) }
        });

        expect(refused).toEqual(['pagination.cursor']);
      }
    );

    it.each([...CULTIVATION_LOG_TYPES])(
      'accepts %s as a type to look for',
      async (type) => {
        const query = await parsedQuery({
          filter: { type: { in: `${type},watering` } }
        });

        expect(query).toHaveProperty(['filter', 'type']);
      }
    );

    it('accepts one or several values for each declared filter', async () => {
      const [bedId, crop, otherCrop] = [
        randomBedId(),
        randomPlantInstanceId(),
        randomPlantInstanceId()
      ];

      const { filter } = await parsedQuery({
        filter: {
          type: { in: 'watering,fertilization' },
          scope: { eq: 'bed' },
          bedId: { eq: bedId },
          plantInstanceId: { in: `${crop},${otherCrop}` },
          permission: { in: 'owner,editor' }
        }
      });

      expect(filter).toEqual({
        type: { in: ['watering', 'fertilization'] },
        scope: { eq: 'bed' },
        bedId: { eq: bedId },
        plantInstanceId: { in: [crop, otherCrop] },
        permission: { in: ['owner', 'editor'] }
      });
    });

    it('accepts the entries for a set of crops as a scope', async () => {
      const { filter } = await parsedQuery({
        filter: { scope: { eq: 'crops' } }
      });

      expect(filter).toEqual({ scope: { eq: 'crops' } });
    });

    it.each([
      { gte: '2026-12-01' },
      { lte: '2026-12-07' },
      { gte: '2026-12-01', lte: '2026-12-07' }
    ])('accepts the days of the work %j', async (date) => {
      expect((await parsedQuery({ filter: { date } })).filter).toEqual({
        date
      });
    });

    it.each([
      ['an unknown type', 'type', { eq: 'grafting' }, 'filter.type.eq'],
      ['an unknown scope', 'scope', { eq: 'garden' }, 'filter.scope.eq'],
      [
        'an unknown permission',
        'permission',
        { eq: 'viewer' },
        'filter.permission.eq'
      ],
      ['a bed that is not a UUID', 'bedId', { eq: 'nope' }, 'filter.bedId.eq'],
      [
        'an undeclared field',
        'recordedAt',
        { gte: '2026-12-01' },
        'filter.recordedAt'
      ],
      [
        'an undeclared operator',
        'type',
        { contains: 'water' },
        'filter.type.contains'
      ],
      [
        'a day that is not in the calendar',
        'date',
        { gte: '2026-02-30' },
        'filter.date.gte'
      ],
      ['an empty day', 'date', { gte: '' }, 'filter.date.gte'],
      [
        'a first day in another format',
        'date',
        { gte: '01/12/2026' },
        'filter.date.gte'
      ],
      [
        'a last day in another format',
        'date',
        { lte: '01/12/2026' },
        'filter.date.lte'
      ],
      [
        'an operator that is no bound of days',
        'date',
        { eq: '2026-12-01' },
        'filter.date.eq'
      ],
      ['a day without operator', 'date', '2026-12-01', 'filter.date'],
      ['an empty value without operator', 'date', '', 'filter.date'],
      ['no bound of days', 'date', {}, 'filter.date'],
      [
        'days in the wrong order',
        'date',
        { gte: '2026-12-07', lte: '2026-12-01' },
        'filter.date'
      ]
    ])('refuses a filter by %s', async (_label, field, operators, key) => {
      expect(await refusedInQuery({ filter: { [field]: operators } })).toEqual([
        key
      ]);
    });
  });

  describe('choosing to reopen what a deleted entry closed', () => {
    const params = { id: randomCultivationLogEntryId() };

    it.each<[string, Fields, boolean | undefined]>([
      ['true', { reopenReminders: 'true' }, true],
      ['false', { reopenReminders: 'false' }, false],
      ['nothing', {}, undefined]
    ])('accepts %s', async (_label, query, expected) => {
      const { res } = buildResponse();

      expect(
        await runWithValidation(
          deleteCultivationLogEntryRequest,
          buildRequest({ params, query }),
          res
        )
      ).toBeUndefined();
      expect(
        getValidatedRequest(res, deleteCultivationLogEntryRequest).query
          .reopenReminders
      ).toBe(expected);
    });

    it.each<[string, Fields, string]>([
      ['another word', { reopenReminders: 'yes' }, 'reopenReminders'],
      [
        'a repeated key',
        { reopenReminders: ['true', 'true'] },
        'reopenReminders'
      ],
      ['an unknown key', { reopen: 'true' }, 'reopen']
    ])('refuses %s', async (_label, query, field) => {
      expect(
        await refusedFields(deleteCultivationLogEntryRequest, {
          params,
          query
        })
      ).toEqual([field]);
    });
  });

  describe.each([
    ['reading one entry', getCultivationLogEntryByIdRequest],
    ['deleting an entry', deleteCultivationLogEntryRequest],
    ['asking what its deletion reopens', previewEntryDeletionRequest]
  ])('%s', (_label, schemas) => {
    const params = { id: randomCultivationLogEntryId() };

    it('takes the id and no unknown query', async () => {
      await expect(validate(schemas, { params })).resolves.toBeUndefined();
      expect(
        await refusedFields(schemas, { params, query: { include: 'bed' } })
      ).toEqual(['include']);
    });

    it('refuses a body', async () => {
      expect(
        await refusedFields(schemas, { params, body: { notes: 'x' } })
      ).toEqual(['notes']);
    });

    it('refuses an id that is not a UUID', async () => {
      expect(await refusedFields(schemas, { params: { id: 'nope' } })).toEqual([
        'id'
      ]);
    });
  });
});
