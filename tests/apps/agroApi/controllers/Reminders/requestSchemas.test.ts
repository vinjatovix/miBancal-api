import { MAX_CROP_BATCH_ITEMS } from '../../../../../src/apps/agroApi/controllers/PlantInstances/requestSchemas.js';
import {
  completeReminderRequest,
  createReminderRequest,
  deleteReminderRequest,
  getReminderByIdRequest,
  getReminderCompletionRequest,
  listRemindersRequest,
  MAX_HARVESTED_SPECIES,
  undoReminderCompletionRequest,
  updateReminderRequest
} from '../../../../../src/apps/agroApi/controllers/Reminders/requestSchemas.js';
import {
  getValidatedRequest,
  type RequestSchemas
} from '../../../../../src/apps/agroApi/middlewares/validateRequest.js';
import {
  REMINDER_TYPES,
  WORK_RECORDING_REMINDER_TYPES,
  type WorkRecordingReminderType
} from '../../../../../src/Contexts/Agro/Reminders/domain/entities/types/ReminderType.js';
import { MAX_CROP_SET } from '../../../../../src/Contexts/Agro/shared/domain/cropSet.js';
import { HttpError } from '../../../../../src/shared/errors/index.js';
import {
  buildRequest,
  buildResponse,
  runWithValidation
} from '../../shared/fixtures/httpFakes.js';

type RequestParts = Parameters<typeof buildRequest>[0];

const validate = async (
  schemas: RequestSchemas,
  parts: RequestParts
): Promise<unknown> => {
  const { res } = buildResponse();

  return runWithValidation(schemas, buildRequest(parts), res);
};

const errorsOf = async (
  schemas: RequestSchemas,
  parts: RequestParts
): Promise<Record<string, string>> => {
  const error = await validate(schemas, parts);

  expect(error).toBeInstanceOf(HttpError);
  expect((error as HttpError).statusCode).toBe(400);

  return (error as HttpError).errors ?? {};
};

const parsedQuery = async (parts: RequestParts): Promise<unknown> => {
  const { res } = buildResponse();

  await expect(
    runWithValidation(listRemindersRequest, buildRequest(parts), res)
  ).resolves.toBeUndefined();

  return getValidatedRequest(res, listRemindersRequest).query;
};

const UNKNOWN_FIELD = 'Unknown field';
const REMINDER_ID = '0b5d1c3e-8f1a-4c2b-9d3e-7a6b5c4d3e2f';
const BED_ID = '11111111-1111-4111-8111-111111111111';
const CROP_ID = '22222222-2222-4222-8222-222222222222';
const OTHER_CROP_ID = '33333333-3333-4333-8333-333333333333';
const THIRD_CROP_ID = '44444444-4444-4444-8444-444444444444';
const PLANT_ID = '55555555-5555-4555-8555-555555555555';
const MALFORMED_DAYS = ['2026-02-30', '2026-3-1', '2026-03-01T08:00:00Z'];
const params = { id: REMINDER_ID };

const bedReminder = {
  id: REMINDER_ID,
  scope: 'bed',
  bedId: BED_ID,
  type: 'watering',
  scheduledDate: '2026-12-05'
};

const cropReminder = {
  ...bedReminder,
  scope: 'crops',
  plantInstanceIds: [CROP_ID]
};

const leastDetails: Partial<Record<WorkRecordingReminderType, object>> = {
  fertilization: { product: { name: 'Nettle slurry' }, method: 'soil' },
  treatment: { product: { name: 'Potassium soap' }, target: 'pest' }
};

const leastWork = (type: WorkRecordingReminderType): object => {
  const details = leastDetails[type];

  return {
    type,
    date: '2026-12-05',
    ...(type === 'harvest' && { harvests: [{ plantId: PLANT_ID }] }),
    ...(details && { details })
  };
};

const cropIds = (count: number): string[] =>
  Array.from(
    { length: count },
    (_, index) =>
      `00000000-0000-4000-8000-${index.toString(16).padStart(12, '0')}`
  );

describe('reminder request schemas', () => {
  describe('creation', () => {
    it.each([
      ['a bed reminder', bedReminder],
      ['a crop reminder for one crop', cropReminder],
      [
        'a crop reminder for the largest set',
        { ...cropReminder, plantInstanceIds: cropIds(MAX_CROP_SET) }
      ],
      ['a reminder with notes', { ...bedReminder, notes: 'Use rain water' }],
      [
        'a reminder due in the past',
        { ...bedReminder, scheduledDate: '2020-01-01' }
      ]
    ])('accepts %s', async (_label, body) => {
      await expect(
        validate(createReminderRequest, { body })
      ).resolves.toBeUndefined();
    });

    it.each(REMINDER_TYPES)('accepts a %s of a whole bed', async (type) => {
      await expect(
        validate(createReminderRequest, { body: { ...bedReminder, type } })
      ).resolves.toBeUndefined();
    });

    it('refuses a crop reminder without its crops', async () => {
      const { plantInstanceIds: _omitted, ...body } = cropReminder;

      const errors = await errorsOf(createReminderRequest, { body });

      expect(errors).toHaveProperty(['plantInstanceIds']);
    });

    it('refuses a bed reminder that names crops', async () => {
      const errors = await errorsOf(createReminderRequest, {
        body: { ...bedReminder, plantInstanceIds: [CROP_ID] }
      });

      expect(errors).toHaveProperty(['plantInstanceIds']);
    });

    it.each([
      ['an empty set', []],
      ['a set larger than the limit', cropIds(MAX_CROP_SET + 1)]
    ])('refuses %s', async (_label, plantInstanceIds) => {
      const errors = await errorsOf(createReminderRequest, {
        body: { ...cropReminder, plantInstanceIds }
      });

      expect(errors).toHaveProperty(['plantInstanceIds']);
    });

    it('refuses an entry that is not a UUID at its position', async () => {
      const errors = await errorsOf(createReminderRequest, {
        body: { ...cropReminder, plantInstanceIds: [CROP_ID, 'not-a-uuid'] }
      });

      expect(errors).toHaveProperty(['plantInstanceIds.1']);
    });

    it('names every repeat after its first occurrence', async () => {
      const errors = await errorsOf(createReminderRequest, {
        body: {
          ...cropReminder,
          plantInstanceIds: [
            CROP_ID,
            OTHER_CROP_ID,
            CROP_ID,
            THIRD_CROP_ID,
            OTHER_CROP_ID
          ]
        }
      });

      expect(errors).toEqual({
        'plantInstanceIds.2': 'is repeated',
        'plantInstanceIds.4': 'is repeated'
      });
    });

    it('refuses the retired single-crop scope', async () => {
      const errors = await errorsOf(createReminderRequest, {
        body: { ...cropReminder, scope: 'instance' }
      });

      expect(errors).toHaveProperty(['scope']);
    });

    it('refuses the retired single-crop field', async () => {
      const errors = await errorsOf(createReminderRequest, {
        body: { ...cropReminder, plantInstanceId: CROP_ID }
      });

      expect(errors).toHaveProperty(['plantInstanceId'], UNKNOWN_FIELD);
    });

    it('allows as many crops in a reminder as in a crop batch', async () => {
      expect(MAX_CROP_SET).toBe(MAX_CROP_BATCH_ITEMS);
      await expect(
        validate(createReminderRequest, {
          body: {
            ...cropReminder,
            plantInstanceIds: cropIds(MAX_CROP_BATCH_ITEMS)
          }
        })
      ).resolves.toBeUndefined();
    });

    it.each([
      ['id', 'not-a-uuid'],
      ['bedId', 'not-a-uuid'],
      ['scope', 'garden'],
      ['type', 'mowing']
    ])('refuses an invalid %s', async (field, value) => {
      const errors = await errorsOf(createReminderRequest, {
        body: { ...bedReminder, [field]: value }
      });

      expect(errors).toHaveProperty([field]);
    });

    it.each(MALFORMED_DAYS)('refuses the due day %s', async (scheduledDate) => {
      const errors = await errorsOf(createReminderRequest, {
        body: { ...bedReminder, scheduledDate }
      });

      expect(errors).toHaveProperty(['scheduledDate']);
    });

    it.each([
      ['blank', '   '],
      ['too long', 'a'.repeat(1001)]
    ])('refuses %s notes', async (_label, notes) => {
      const errors = await errorsOf(createReminderRequest, {
        body: { ...bedReminder, notes }
      });

      expect(errors).toHaveProperty(['notes']);
    });

    it.each(['id', 'scope', 'bedId', 'type', 'scheduledDate'])(
      'refuses a reminder without %s',
      async (field) => {
        const body = Object.fromEntries(
          Object.entries(bedReminder).filter(([key]) => key !== field)
        );

        const errors = await errorsOf(createReminderRequest, { body });

        expect(errors).toHaveProperty([field]);
      }
    );

    it.each([
      'userId',
      'status',
      'resolvedAt',
      'version',
      'origin',
      'cause',
      'deferral',
      'resolutionCode'
    ])('refuses the server-owned field %s', async (field) => {
      const errors = await errorsOf(createReminderRequest, {
        body: { ...bedReminder, [field]: 'x' }
      });

      expect(errors).toEqual({ [field]: UNKNOWN_FIELD });
    });
  });

  describe('creation linked to an anomaly', () => {
    const treatment = { ...bedReminder, type: 'treatment' };

    it('accepts a treatment linked to an anomaly and trims the slug', async () => {
      const { res } = buildResponse();

      await expect(
        runWithValidation(
          createReminderRequest,
          buildRequest({ body: { ...treatment, anomalySlug: '  aphid ' } }),
          res
        )
      ).resolves.toBeUndefined();

      expect(
        getValidatedRequest(res, createReminderRequest).body
      ).toMatchObject({ anomalySlug: 'aphid' });
    });

    it.each(REMINDER_TYPES.filter((type) => type !== 'treatment'))(
      'refuses an anomaly slug on a %s reminder',
      async (type) => {
        const errors = await errorsOf(createReminderRequest, {
          body: { ...bedReminder, type, anomalySlug: 'aphid' }
        });

        expect(errors).toHaveProperty(['anomalySlug']);
      }
    );

    it.each([
      ['blank', '   '],
      ['malformed', 'Powdery Mildew'],
      ['too long', 'a'.repeat(121)],
      ['null', null]
    ])('refuses a %s anomaly slug', async (_label, anomalySlug) => {
      const errors = await errorsOf(createReminderRequest, {
        body: { ...treatment, anomalySlug }
      });

      expect(errors).toHaveProperty(['anomalySlug']);
    });
  });

  describe('completion with its work', () => {
    const errorsOfWork = (body: object): Promise<Record<string, string>> =>
      errorsOf(completeReminderRequest, { params, body });

    it.each(WORK_RECORDING_REMINDER_TYPES)(
      'accepts a %s with its least data, alone and with notes',
      async (type) => {
        const work = leastWork(type);

        await expect(
          validate(completeReminderRequest, { params, body: work })
        ).resolves.toBeUndefined();
        await expect(
          validate(completeReminderRequest, {
            params,
            body: { ...work, notes: 'After the rain' }
          })
        ).resolves.toBeUndefined();
      }
    );

    it('accepts the largest harvest, with and without weights', async () => {
      const harvests = cropIds(MAX_HARVESTED_SPECIES).map((plantId, index) => ({
        plantId,
        ...(index === 0 && { yieldGrams: 2000 })
      }));

      await expect(
        validate(completeReminderRequest, {
          params,
          body: { ...leastWork('harvest'), harvests }
        })
      ).resolves.toBeUndefined();
    });

    it.each(WORK_RECORDING_REMINDER_TYPES)(
      'refuses a %s without its day',
      async (type) => {
        const errors = await errorsOfWork({
          ...leastWork(type),
          date: undefined
        });

        expect(Object.keys(errors)).toEqual(['date']);
      }
    );

    it.each(MALFORMED_DAYS)('refuses the day %s', async (date) => {
      const errors = await errorsOfWork({ ...leastWork('watering'), date });

      expect(Object.keys(errors)).toEqual(['date']);
    });

    it.each(
      REMINDER_TYPES.filter(
        (type) =>
          !(WORK_RECORDING_REMINDER_TYPES as readonly string[]).includes(type)
      )
    )('refuses a %s, which records no work', async (type) => {
      const errors = await errorsOfWork({ type, date: '2026-12-05' });

      expect(Object.keys(errors)).toEqual(['type']);
    });

    it.each(['fertilization', 'treatment'] as const)(
      'refuses a %s without details',
      async (type) => {
        const errors = await errorsOfWork({ type, date: '2026-12-05' });

        expect(Object.keys(errors)).toEqual(['details']);
      }
    );

    it.each(['weeding', 'staking', 'harvest'] as const)(
      'refuses a %s with details',
      async (type) => {
        const errors = await errorsOfWork({
          ...leastWork(type),
          details: { yieldGrams: 2000 }
        });

        expect(errors).toEqual({ details: UNKNOWN_FIELD });
      }
    );

    it.each([
      ['without its species', undefined],
      ['of no species', []],
      [
        'of more species than the limit',
        cropIds(MAX_HARVESTED_SPECIES + 1).map((plantId) => ({ plantId }))
      ]
    ])('refuses a harvest %s', async (_label, harvests) => {
      const errors = await errorsOfWork({ ...leastWork('harvest'), harvests });

      expect(Object.keys(errors)).toEqual(['harvests']);
    });

    it('names the species at fault by its place in the harvest', async () => {
      const errors = await errorsOfWork({
        ...leastWork('harvest'),
        harvests: [{ plantId: PLANT_ID }, { plantId: 'not-a-uuid' }]
      });

      expect(Object.keys(errors)).toEqual(['harvests.1.plantId']);
    });

    it.each(['bedId', 'harvests', 'status'])(
      'refuses the unknown field %s in a watering',
      async (field) => {
        const errors = await errorsOfWork({
          ...leastWork('watering'),
          [field]: 'x'
        });

        expect(errors).toEqual({ [field]: UNKNOWN_FIELD });
      }
    );
  });

  describe('read by id', () => {
    it('accepts a reminder id', async () => {
      await expect(
        validate(getReminderByIdRequest, { params })
      ).resolves.toBeUndefined();
    });

    it('refuses an id that is not a UUID', async () => {
      const errors = await errorsOf(getReminderByIdRequest, {
        params: { id: 'not-a-uuid' }
      });

      expect(errors).toHaveProperty(['id']);
    });
  });

  describe('listing', () => {
    it('accepts one or both permissions', async () => {
      await expect(
        parsedQuery({ query: { filter: { permission: { eq: 'editor' } } } })
      ).resolves.toMatchObject({ filter: { permission: { eq: 'editor' } } });
      await expect(
        parsedQuery({
          query: { filter: { permission: { in: 'owner,editor' } } }
        })
      ).resolves.toMatchObject({
        filter: { permission: { in: ['owner', 'editor'] } }
      });
    });

    it('refuses an unknown permission', async () => {
      const errors = await errorsOf(listRemindersRequest, {
        query: { filter: { permission: { eq: 'viewer' } } }
      });

      expect(Object.keys(errors)).toEqual(['filter.permission.eq']);
    });

    it.each([
      ['status', { eq: 'pending' }],
      ['type', { in: 'watering,pruning' }],
      ['type', { in: 'sowing,thinning,prickingOut,soilPreparation' }],
      ['bedId', { eq: BED_ID }],
      ['plantInstanceIds', { has: CROP_ID }],
      ['plantInstanceIds', { hasAny: `${CROP_ID},${OTHER_CROP_ID}` }],
      ['scheduledDate', { gte: '2026-12-01', lte: '2026-12-07' }],
      ['anomaly', { eq: 'aphid' }],
      ['anomaly', { in: 'aphid,powdery-mildew' }]
    ])('accepts a filter on %s', async (field, operators) => {
      const query = await parsedQuery({
        query: { filter: { [field]: operators } }
      });

      expect(query).toHaveProperty(['filter', field]);
    });

    it('accepts a sort by due day in either direction', async () => {
      const query = await parsedQuery({
        query: { sort: { scheduledDate: 'desc' } }
      });

      expect(query).toMatchObject({ sort: { scheduledDate: 'desc' } });
    });

    it('pages with the standard defaults', async () => {
      const query = await parsedQuery({ query: {} });

      expect(query).toEqual({ pagination: { page: 1, limit: 25 } });
    });

    it.each([
      ['status', 'eq', 'done'],
      ['type', 'eq', 'mowing'],
      ['bedId', 'eq', 'not-a-uuid'],
      ['anomaly', 'eq', 'Powdery Mildew']
    ])('refuses an invalid %s value', async (field, operator, value) => {
      const errors = await errorsOf(listRemindersRequest, {
        query: { filter: { [field]: { [operator]: value } } }
      });

      expect(errors).toHaveProperty([`filter.${field}.${operator}`]);
    });

    it('refuses a range of due days that starts after it ends', async () => {
      const errors = await errorsOf(listRemindersRequest, {
        query: {
          filter: { scheduledDate: { gte: '2026-12-07', lte: '2026-12-01' } }
        }
      });

      expect(Object.keys(errors)).toEqual(['filter.scheduledDate']);
    });

    it('refuses a crop filter item that is not a UUID', async () => {
      const errors = await errorsOf(listRemindersRequest, {
        query: { filter: { plantInstanceIds: { hasAny: `${CROP_ID},nope` } } }
      });

      expect(errors).toHaveProperty(['filter.plantInstanceIds.hasAny.1']);
    });

    it('refuses the retired single-crop filter', async () => {
      const errors = await errorsOf(listRemindersRequest, {
        query: { filter: { plantInstanceId: { eq: CROP_ID } } }
      });

      expect(errors).toEqual({ 'filter.plantInstanceId': UNKNOWN_FIELD });
    });

    it('refuses the crop filter with in, pointing at hasAny', async () => {
      const errors = await errorsOf(listRemindersRequest, {
        query: { filter: { plantInstanceIds: { in: CROP_ID } } }
      });

      expect(errors['filter.plantInstanceIds.in']).toContain('hasAny');
    });

    it('refuses more anomalies than the list limit', async () => {
      const slugs = Array.from({ length: 201 }, (_, index) => `pest-${index}`);

      const errors = await errorsOf(listRemindersRequest, {
        query: { filter: { anomaly: { in: slugs.join(',') } } }
      });

      expect(errors).toHaveProperty(['filter.anomaly.in']);
    });

    it('refuses an undeclared filter', async () => {
      const errors = await errorsOf(listRemindersRequest, {
        query: { filter: { userId: { eq: BED_ID } } }
      });

      expect(errors).toEqual({ 'filter.userId': UNKNOWN_FIELD });
    });

    it('refuses an undeclared sort key', async () => {
      const errors = await errorsOf(listRemindersRequest, {
        query: { sort: { createdAt: 'asc' } }
      });

      expect(errors).toHaveProperty(['sort.createdAt']);
    });

    it('refuses a page larger than the limit', async () => {
      const errors = await errorsOf(listRemindersRequest, {
        query: { pagination: { limit: '101' } }
      });

      expect(errors).toHaveProperty(['pagination.limit']);
    });
  });

  describe('update', () => {
    it.each([
      ['an empty patch', {}],
      ['a completion', { status: 'completed' }],
      [
        'a dismissal with reason',
        { status: 'dismissed', dismissedReason: 'Rain' }
      ],
      ['a reason alone', { dismissedReason: 'Rain' }],
      [
        'a reopening that clears the reason',
        { status: 'pending', dismissedReason: null }
      ],
      [
        'a completion that clears the reason',
        { status: 'completed', dismissedReason: null }
      ],
      ['a reschedule', { scheduledDate: '2026-12-09' }],
      ['a new type', { type: 'pruning' }],
      ['a change into a sowing', { type: 'sowing' }],
      ['new notes', { notes: 'Use rain water' }],
      ['cleared notes', { notes: null }]
    ])('accepts %s', async (_label, body) => {
      await expect(
        validate(updateReminderRequest, { params, body })
      ).resolves.toBeUndefined();
    });

    it.each(['pending', 'completed'])(
      'refuses a reason with status %s',
      async (status) => {
        const errors = await errorsOf(updateReminderRequest, {
          params,
          body: { status, dismissedReason: 'Rain' }
        });

        expect(errors).toHaveProperty(['dismissedReason']);
      }
    );

    it.each([
      ['status', 'done'],
      ['dismissedReason', '   '],
      ['dismissedReason', 'a'.repeat(201)],
      ['notes', '   '],
      ['notes', 'a'.repeat(1001)],
      ['type', 'mowing'],
      ['scheduledDate', '2026-02-30'],
      ['scheduledDate', null],
      ['type', null],
      ['status', null]
    ])('refuses %s set to %j', async (field, value) => {
      const errors = await errorsOf(updateReminderRequest, {
        params,
        body: { [field]: value }
      });

      expect(errors).toHaveProperty([field]);
    });

    it.each([
      'scope',
      'bedId',
      'plantInstanceIds',
      'plantInstanceId',
      'userId',
      'resolvedAt',
      'version',
      'origin',
      'cause',
      'anomalySlug',
      'deferral',
      'resolutionCode'
    ])('refuses the immutable field %s', async (field) => {
      const errors = await errorsOf(updateReminderRequest, {
        params,
        body: { [field]: 'x' }
      });

      expect(errors).toEqual({ [field]: UNKNOWN_FIELD });
    });
  });

  describe.each([
    ['reading its completion', getReminderCompletionRequest],
    ['undoing its completion', undoReminderCompletionRequest]
  ])('%s', (_label, request) => {
    it('accepts a reminder id with no query or body', async () => {
      await expect(validate(request, { params })).resolves.toBeUndefined();
    });

    it.each([
      ['an id that is not a UUID', { params: { id: 'not-a-uuid' } }, 'id'],
      ['a query string', { params, query: { force: 'true' } }, 'force'],
      ['a body', { params, body: { date: '2026-12-05' } }, 'date']
    ])('refuses %s', async (_case, parts, field) => {
      expect(Object.keys(await errorsOf(request, parts))).toEqual([field]);
    });
  });

  describe('deletion', () => {
    it('accepts a reminder id with no query or body', async () => {
      await expect(
        validate(deleteReminderRequest, { params })
      ).resolves.toBeUndefined();
    });

    it('refuses a query string', async () => {
      const errors = await errorsOf(deleteReminderRequest, {
        params,
        query: { force: 'true' }
      });

      expect(errors).toEqual({ force: UNKNOWN_FIELD });
    });

    it('refuses a body', async () => {
      const errors = await errorsOf(deleteReminderRequest, {
        params,
        body: { status: 'pending' }
      });

      expect(errors).toEqual({ status: UNKNOWN_FIELD });
    });
  });
});
