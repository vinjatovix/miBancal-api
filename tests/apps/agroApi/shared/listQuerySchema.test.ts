import httpStatus from 'http-status';
import { z } from 'zod';

import {
  getValidatedRequest,
  type RequestSchemas
} from '../../../../src/apps/agroApi/middlewares/validateRequest.js';
import {
  booleanField,
  cursorPaginationSchema,
  dayRangeField,
  enumField,
  fieldsetSchema,
  identifierField,
  includeSchema,
  LIST_LIMITS,
  listField,
  listQuerySchema,
  monthItem,
  rangeField,
  readQuerySchema,
  textField,
  textItem
} from '../../../../src/apps/agroApi/shared/listQuerySchema.js';
import { REQUEST_LIMITS } from '../../../../src/apps/agroApi/shared/requestSchemas.js';
import { HttpError } from '../../../../src/shared/errors/index.js';
import {
  buildRequest,
  buildResponse,
  runWithValidation
} from './fixtures/httpFakes.js';

const UNKNOWN_FIELD = 'Unknown field';
const USE_IN = "Use 'in' to match any of several values";
const USE_HAS_ANY = "Use 'hasAny' to match any of several values";
const ONE_OPERATOR = 'Use one operator per field';
const DAY_RANGE = "Use 'gte', 'lte' or both";

const UUID_A = '0190a6a0-0000-7000-8000-000000000001';
const UUID_B = '0190a6a0-0000-7000-8000-000000000002';

const SENTINEL = 'zz-sentinel-9f3c';

const uuids = (count: number): string[] =>
  Array.from(
    { length: count },
    (_, i) => `0190a6a0-0000-7000-8000-${String(i).padStart(12, '0')}`
  );

// A listing that declares one field of every type.
const listThingsRequest = {
  query: listQuerySchema({
    filter: {
      name: textField(),
      owner: identifierField(),
      batch: identifierField({ maxItems: REQUEST_LIMITS.batchIds }),
      lifeCycle: enumField(['annual', 'biennial', 'perennial']),
      tags: listField(textItem),
      months: listField(monthItem),
      size: rangeField(),
      flag: booleanField(),
      due: dayRangeField()
    },
    sortableKeys: ['name', 'slug']
  })
} satisfies RequestSchemas;

type Query = Record<string, unknown>;

const errorsOf = async (query: Query): Promise<Record<string, string>> => {
  const error = await runWithValidation(
    listThingsRequest,
    buildRequest({ query }),
    buildResponse().res
  );

  expect(error).toBeInstanceOf(HttpError);
  expect((error as HttpError).statusCode).toBe(httpStatus.BAD_REQUEST);

  return (error as HttpError).errors ?? {};
};

const parsedOf = async (query: Query) => {
  const { res } = buildResponse();
  const error = await runWithValidation(
    listThingsRequest,
    buildRequest({ query }),
    res
  );
  expect(error).toBeUndefined();

  return getValidatedRequest(res, listThingsRequest).query;
};

const filterOf = async (filter: Query) => (await parsedOf({ filter })).filter;

const DEFAULT_PAGINATION = {
  page: LIST_LIMITS.defaultPage,
  limit: LIST_LIMITS.defaultPageSize
};

describe('listQuerySchema', () => {
  describe('operators by field type', () => {
    it.each([
      ['text', 'name', 'eq', 'Rose'],
      ['text', 'name', 'contains', 'ros'],
      ['text', 'name', 'startsWith', 'Ro'],
      ['text', 'name', 'endsWith', 'se'],
      ['identifier', 'owner', 'eq', UUID_A],
      ['enumerated', 'lifeCycle', 'eq', 'annual'],
      ['list', 'tags', 'has', 'red'],
      ['range', 'size', 'eq', '20'],
      ['boolean', 'flag', 'eq', 'true']
    ])(
      'should accept %s field %s with %s',
      async (_type, field, operator, value) => {
        const filter = await filterOf({ [field]: { [operator]: value } });

        expect(filter).toHaveProperty([field, operator]);
      }
    );

    it.each([
      ['text', 'name', 'in', 'Rose,Lily'],
      ['identifier', 'owner', 'in', `${UUID_A},${UUID_B}`],
      ['enumerated', 'lifeCycle', 'in', 'annual,biennial'],
      ['list', 'tags', 'hasAny', 'red,blue']
    ])(
      'should accept %s field %s with the list operator %s',
      async (_type, field, operator, value) => {
        const filter = await filterOf({ [field]: { [operator]: value } });

        expect(filter).toHaveProperty([field, operator]);
      }
    );

    it.each([
      ['name', 'regex'],
      ['name', 'gt'],
      ['owner', 'contains'],
      ['lifeCycle', 'startsWith'],
      ['tags', 'contains'],
      ['size', 'lte'],
      ['size', 'in'],
      ['flag', 'in']
    ])(
      'should reject %s with the undeclared operator %s',
      async (field, operator) => {
        const errors = await errorsOf({
          filter: { [field]: { [operator]: 'x' } }
        });

        expect(errors).toEqual({
          [`filter.${field}.${operator}`]: UNKNOWN_FIELD
        });
      }
    );

    it('should reject an undeclared field', async () => {
      const errors = await errorsOf({ filter: { password: { eq: 'x' } } });

      expect(errors).toEqual({ 'filter.password': UNKNOWN_FIELD });
    });
  });

  describe('single-value operators', () => {
    it('should trim the value', async () => {
      const filter = await filterOf({ name: { contains: '  ros  ' } });

      expect(filter).toEqual({ name: { contains: 'ros' } });
    });

    it.each([
      ['an array', ['Rose', 'Lily']],
      ['a nested object', { $ne: 'x' }],
      ['an empty value', ''],
      ['a blank value', '   ']
    ])('should reject %s', async (_label, value) => {
      const errors = await errorsOf({ filter: { name: { eq: value } } });

      expect(errors).toHaveProperty(['filter.name.eq']);
    });

    it('should hint at in when eq holds a comma', async () => {
      const errors = await errorsOf({ filter: { name: { eq: 'Rose,Lily' } } });

      expect(errors).toEqual({ 'filter.name.eq': USE_IN });
    });

    it('should hint at hasAny when has holds a comma', async () => {
      const errors = await errorsOf({ filter: { tags: { has: 'red,blue' } } });

      expect(errors).toEqual({ 'filter.tags.has': USE_HAS_ANY });
    });

    it.each(['contains', 'startsWith', 'endsWith'])(
      'should keep commas literal in %s',
      async (operator) => {
        const filter = await filterOf({ name: { [operator]: 'a, b' } });

        expect(filter).toEqual({ name: { [operator]: 'a, b' } });
      }
    );
  });

  describe('list operators', () => {
    it.each([
      ['a comma-separated string', ' Rose , ,Lily '],
      ['a repeated key', ['Rose', ' ', 'Lily']]
    ])('should accept %s', async (_label, value) => {
      const filter = await filterOf({ name: { in: value } });

      expect(filter).toEqual({ name: { in: ['Rose', 'Lily'] } });
    });

    it.each([
      ['no entry left', ' , , '],
      ['a nested object', { $ne: 'x' }],
      [
        'more entries than allowed',
        Array.from(
          { length: REQUEST_LIMITS.listItems + 1 },
          (_, i) => `n${i}`
        ).join(',')
      ]
    ])('should reject %s', async (_label, value) => {
      const errors = await errorsOf({ filter: { name: { in: value } } });

      expect(errors).toHaveProperty(['filter.name.in']);
    });

    it.each([
      ['lifeCycle', 'in', 'annual,yearly', 'filter.lifeCycle.in.1'],
      ['months', 'hasAny', '3,4,13', 'filter.months.hasAny.2'],
      ['owner', 'in', `${UUID_A},not-a-uuid`, 'filter.owner.in.1']
    ])(
      'should report an invalid entry of %s.%s at its index',
      async (field, operator, value, path) => {
        const errors = await errorsOf({
          filter: { [field]: { [operator]: value } }
        });

        expect(Object.keys(errors)).toEqual([path]);
      }
    );
  });

  describe('identifier lists with their own cap', () => {
    it('should keep the shared cap when no cap is given', async () => {
      const filter = await filterOf({
        owner: { in: uuids(REQUEST_LIMITS.listItems).join(',') }
      });

      expect(filter?.owner?.in).toHaveLength(REQUEST_LIMITS.listItems);
    });

    it('should reject one entry above the shared cap when no cap is given', async () => {
      const errors = await errorsOf({
        filter: { owner: { in: uuids(REQUEST_LIMITS.listItems + 1).join(',') } }
      });

      expect(Object.keys(errors)).toEqual(['filter.owner.in']);
    });

    it('should accept as many entries as its cap', async () => {
      const filter = await filterOf({
        batch: { in: uuids(REQUEST_LIMITS.batchIds) }
      });

      expect(filter?.batch?.in).toHaveLength(REQUEST_LIMITS.batchIds);
    });

    it('should reject one entry above its cap', async () => {
      const errors = await errorsOf({
        filter: { batch: { in: uuids(REQUEST_LIMITS.batchIds + 1).join(',') } }
      });

      expect(Object.keys(errors)).toEqual(['filter.batch.in']);
    });

    it('should count repeated entries as sent', async () => {
      const repeated = Array.from(
        { length: REQUEST_LIMITS.batchIds + 1 },
        () => UUID_A
      );

      const errors = await errorsOf({ filter: { batch: { in: repeated } } });

      expect(Object.keys(errors)).toEqual(['filter.batch.in']);
    });

    it('should drop blank entries before counting', async () => {
      const filter = await filterOf({ batch: { in: `${UUID_A},,${UUID_B}` } });

      expect(filter).toEqual({ batch: { in: [UUID_A, UUID_B] } });
    });

    it('should reject a list with no entry left', async () => {
      const errors = await errorsOf({ filter: { batch: { in: ' , ' } } });

      expect(Object.keys(errors)).toEqual(['filter.batch.in']);
    });

    it('should report a malformed entry at its index', async () => {
      const errors = await errorsOf({
        filter: { batch: { in: `${UUID_A},not-a-uuid` } }
      });

      expect(Object.keys(errors)).toEqual(['filter.batch.in.1']);
    });

    it('should still reject eq and in together', async () => {
      const errors = await errorsOf({
        filter: { batch: { eq: UUID_A, in: UUID_B } }
      });

      expect(errors).toEqual({ 'filter.batch': ONE_OPERATOR });
    });
  });

  describe('item types', () => {
    it.each([
      ['text too long', 'name', 'eq', 'x'.repeat(REQUEST_LIMITS.shortText + 1)],
      ['a value outside the enumeration', 'lifeCycle', 'eq', 'yearly'],
      ['an identifier that is not a UUID', 'owner', 'eq', 'abc'],
      ['a number that is not decimal', 'size', 'eq', '1e3'],
      ['a number that is not a number', 'size', 'eq', 'abc'],
      ['a month above 12', 'months', 'has', '13'],
      ['a month below 1', 'months', 'has', '0'],
      ['a month that is not whole', 'months', 'has', '1.5'],
      ['a boolean that is not true or false', 'flag', 'eq', 'yes']
    ])('should reject %s', async (_label, field, operator, value) => {
      const errors = await errorsOf({
        filter: { [field]: { [operator]: value } }
      });

      expect(Object.keys(errors)).toEqual([`filter.${field}.${operator}`]);
    });

    it('should decode typed values', async () => {
      const filter = await filterOf({
        size: { eq: '-2.5' },
        months: { hasAny: '3,12' },
        lifeCycle: { in: 'annual,perennial' },
        flag: { eq: ' false ' }
      });

      expect(filter).toEqual({
        size: { eq: -2.5 },
        months: { hasAny: [3, 12] },
        lifeCycle: { in: ['annual', 'perennial'] },
        flag: { eq: false }
      });
    });

    it('should take one value for has', async () => {
      const filter = await filterOf({ months: { has: '5' } });

      expect(filter).toEqual({ months: { has: 5 } });
    });
  });

  describe('operator hints', () => {
    it.each([
      ['name', 'has'],
      ['name', 'hasAny'],
      ['owner', 'hasAny'],
      ['lifeCycle', 'has']
    ])('should hint at in for %s.%s', async (field, operator) => {
      const errors = await errorsOf({
        filter: { [field]: { [operator]: 'x' } }
      });

      expect(errors).toEqual({ [`filter.${field}.${operator}`]: USE_IN });
    });

    it('should hint at hasAny for in on a list field', async () => {
      const errors = await errorsOf({ filter: { tags: { in: 'red,blue' } } });

      expect(errors).toEqual({ 'filter.tags.in': USE_HAS_ANY });
    });
  });

  describe('one operator per field', () => {
    it('should reject two operators on the same field', async () => {
      const errors = await errorsOf({
        filter: { name: { contains: 'ros', eq: 'Rosaceae' } }
      });

      expect(errors).toEqual({ 'filter.name': ONE_OPERATOR });
    });

    it('should reject a field without operators', async () => {
      const errors = await errorsOf({ filter: { name: {} } });

      expect(errors).toEqual({ 'filter.name': ONE_OPERATOR });
    });

    it('should accept one operator on each of several fields', async () => {
      const filter = await filterOf({
        name: { contains: 'ros' },
        lifeCycle: { eq: 'annual' }
      });

      expect(filter).toEqual({
        name: { contains: 'ros' },
        lifeCycle: { eq: 'annual' }
      });
    });
  });

  describe('day range', () => {
    it.each([
      ['a start alone', { gte: '2026-12-01' }],
      ['an end alone', { lte: '2026-12-07' }],
      ['both bounds', { gte: '2026-12-01', lte: '2026-12-07' }]
    ])('should accept %s', async (_label, range) => {
      const filter = await filterOf({ due: range });

      expect(filter).toEqual({ due: range });
    });

    it('should accept the same day in both bounds', async () => {
      const oneDay = { gte: '2026-12-01', lte: '2026-12-01' };

      expect(await filterOf({ due: oneDay })).toEqual({ due: oneDay });
    });

    it.each([
      [
        'the range when it starts after it ends',
        { gte: '2026-12-07', lte: '2026-12-01' },
        'filter.due'
      ],
      [
        'only the bound that is no calendar day in a swapped range',
        { gte: '2026-12-32', lte: '2026-12-01' },
        'filter.due.gte'
      ],
      [
        'only the unknown operator in a swapped range',
        { gte: '2026-12-07', lte: '2026-12-01', eq: '2026-12-03' },
        'filter.due.eq'
      ]
    ])('should name %s', async (_label, range, path) => {
      const errors = await errorsOf({ filter: { due: range } });

      expect(Object.keys(errors)).toEqual([path]);
    });

    it.each(['gte', 'lte'])(
      'should reject a %s bound that is not a calendar day',
      async (bound) => {
        const errors = await errorsOf({
          filter: { due: { [bound]: '2026-02-30' } }
        });

        expect(errors).toHaveProperty([`filter.due.${bound}`]);
      }
    );

    it.each(['eq', 'in', 'gt', 'lt', 'contains'])(
      'should reject the undeclared operator %s',
      async (operator) => {
        const errors = await errorsOf({
          filter: { due: { [operator]: '2026-12-01' } }
        });

        expect(errors).toEqual({ [`filter.due.${operator}`]: UNKNOWN_FIELD });
      }
    );

    it('should reject a range without bounds', async () => {
      const errors = await errorsOf({ filter: { due: {} } });

      expect(errors).toEqual({ 'filter.due': DAY_RANGE });
    });
  });

  describe('sort', () => {
    it('should accept declared keys with asc or desc', async () => {
      const { sort } = await parsedOf({ sort: { name: 'asc', slug: 'desc' } });

      expect(sort).toEqual({ name: 'asc', slug: 'desc' });
    });

    it.each([
      ['an uppercase direction', { name: 'ASC' }, 'sort.name'],
      ['another direction', { name: 'up' }, 'sort.name'],
      ['an undeclared key', { password: 'asc' }, 'sort.password'],
      ['the JSON-string form', '{"name":"asc"}', 'sort']
    ])('should reject %s', async (_label, sort, path) => {
      const errors = await errorsOf({ sort });

      expect(Object.keys(errors)).toEqual([path]);
    });

    it('should leave out an empty sort', async () => {
      const query = await parsedOf({ sort: {} });

      expect(query).not.toHaveProperty('sort');
    });
  });

  describe('pagination', () => {
    it('should apply the defaults when absent', async () => {
      const query = await parsedOf({});

      expect(query).toEqual({ pagination: DEFAULT_PAGINATION });
    });

    it('should decode page and limit', async () => {
      const { pagination } = await parsedOf({
        pagination: { page: '2', limit: String(LIST_LIMITS.maxPageSize) }
      });

      expect(pagination).toEqual({ page: 2, limit: LIST_LIMITS.maxPageSize });
    });

    it('should apply the default of a missing value', async () => {
      const { pagination } = await parsedOf({ pagination: { page: '3' } });

      expect(pagination).toEqual({
        page: 3,
        limit: LIST_LIMITS.defaultPageSize
      });
    });

    it.each([
      ['page', '0'],
      ['page', '-1'],
      ['page', '1.5'],
      ['page', '1e3'],
      ['page', '0x10'],
      ['page', ''],
      ['page', '99999999999999999999'],
      ['limit', 'abc'],
      ['limit', String(LIST_LIMITS.maxPageSize + 1)]
    ])('should reject %s %j', async (key, value) => {
      const errors = await errorsOf({ pagination: { [key]: value } });

      expect(Object.keys(errors)).toEqual([`pagination.${key}`]);
    });

    it('should name the maximum page size when limit is too big', async () => {
      const errors = await errorsOf({
        pagination: { limit: String(LIST_LIMITS.maxPageSize + 1) }
      });

      expect(errors['pagination.limit']).toContain(
        String(LIST_LIMITS.maxPageSize)
      );
    });

    it('should reject an unknown pagination key', async () => {
      const errors = await errorsOf({ pagination: { size: '5' } });

      expect(errors).toEqual({ 'pagination.size': UNKNOWN_FIELD });
    });
  });

  describe('top level', () => {
    it.each(['include', 'foo'])(
      'should reject the unknown key %s',
      async (key) => {
        const errors = await errorsOf({ [key]: 'x' });

        expect(errors).toEqual({ [key]: UNKNOWN_FIELD });
      }
    );

    it('should reject a filter sent as text', async () => {
      const errors = await errorsOf({ filter: 'name' });

      expect(Object.keys(errors)).toEqual(['filter']);
    });
  });

  describe('error messages', () => {
    it.each([
      ['an unknown operator', { filter: { name: { [SENTINEL]: 'x' } } }],
      ['a wrong type', { filter: { name: { eq: [SENTINEL, SENTINEL] } } }],
      ['a wrong enum value', { filter: { lifeCycle: { eq: SENTINEL } } }],
      ['a comma in eq', { filter: { name: { eq: `${SENTINEL},x` } } }],
      [
        'two operators',
        { filter: { name: { eq: SENTINEL, contains: SENTINEL } } }
      ],
      ['a limit too big', { pagination: { limit: '1000000' } }],
      ['an invalid sort', { sort: { name: SENTINEL } }],
      ['a wrong UUID', { filter: { owner: { in: `${SENTINEL},x` } } }],
      ['a wrong number', { filter: { size: { eq: SENTINEL } } }]
    ])('should not echo the value for %s', async (_label, query) => {
      const errors = await errorsOf(query);

      for (const message of Object.values(errors)) {
        expect(message).not.toContain(SENTINEL);
      }
    });

    it('should state the expected values of an enumeration', async () => {
      const errors = await errorsOf({
        filter: { lifeCycle: { eq: 'yearly' } }
      });

      expect(errors['filter.lifeCycle.eq']).toContain('perennial');
    });
  });
});

const THING_FIELDS = ['id', 'identity', 'traits', 'status'] as const;
const THING_RELATIONS = ['family', 'owner'] as const;

// A listing and a single read that declare `fields[things]` and `include`.
const selectingRequests = {
  list: {
    query: listQuerySchema({
      filter: { name: textField() },
      sortableKeys: ['name'],
      fields: fieldsetSchema('things', THING_FIELDS),
      include: includeSchema(THING_RELATIONS)
    })
  },
  read: {
    query: readQuerySchema({
      fields: fieldsetSchema('things', THING_FIELDS),
      include: includeSchema(THING_RELATIONS)
    })
  }
} satisfies Record<string, RequestSchemas>;

type SelectingRoute = keyof typeof selectingRequests;

const selectionErrorsOf = async (
  route: SelectingRoute,
  query: Query
): Promise<Record<string, string>> => {
  const error = await runWithValidation(
    selectingRequests[route],
    buildRequest({ query }),
    buildResponse().res
  );

  expect(error).toBeInstanceOf(HttpError);
  expect((error as HttpError).statusCode).toBe(httpStatus.BAD_REQUEST);

  return (error as HttpError).errors ?? {};
};

const selectionOf = async (route: SelectingRoute, query: Query) => {
  const { res } = buildResponse();
  const error = await runWithValidation(
    selectingRequests[route],
    buildRequest({ query }),
    res
  );
  expect(error).toBeUndefined();

  return getValidatedRequest(res, selectingRequests[route]).query;
};

describe.each<SelectingRoute>(['list', 'read'])(
  'fields and include (%s query)',
  (route) => {
    describe('fields', () => {
      it('should leave fields out when absent', async () => {
        const query = await selectionOf(route, {});

        expect(query).not.toHaveProperty('fields');
        expect(query).not.toHaveProperty('include');
      });

      it.each([
        ['a comma-separated string', ' identity , traits '],
        ['a repeated key', ['identity', ' ', 'traits']],
        ['repeated names', 'identity,traits,identity'],
        ['any order', 'traits,identity']
      ])('should normalize %s', async (_label, value) => {
        const query = await selectionOf(route, { fields: { things: value } });

        expect(query.fields).toEqual(['identity', 'traits']);
      });

      it('should drop id, which is always sent', async () => {
        const query = await selectionOf(route, {
          fields: { things: 'id,status' }
        });

        expect(query.fields).toEqual(['status']);
      });

      it('should read only id as an empty fieldset', async () => {
        const query = await selectionOf(route, { fields: { things: 'id' } });

        expect(query.fields).toEqual([]);
      });

      it.each([
        ['an unknown name', 'identity,colour'],
        ['a name in the wrong case', 'Identity'],
        ['a nested path', 'identity.name'],
        ['an empty list', ''],
        ['a list of blanks', ' , '],
        ['a nested object', { $ne: 'x' }]
      ])('should reject %s at the fieldset', async (_label, value) => {
        const errors = await selectionErrorsOf(route, {
          fields: { things: value }
        });

        expect(Object.keys(errors)).toEqual(['fields.things']);
      });

      it('should reject fields sent as text', async () => {
        const errors = await selectionErrorsOf(route, { fields: 'identity' });

        expect(Object.keys(errors)).toEqual(['fields']);
      });

      it('should reject the fieldset of another resource type', async () => {
        const errors = await selectionErrorsOf(route, {
          fields: { others: 'name' }
        });

        expect(errors).toHaveProperty(['fields.others'], UNKNOWN_FIELD);
      });
    });

    describe('include', () => {
      it.each([
        ['a comma-separated string', ' owner , family '],
        ['a repeated key', ['owner', 'family']],
        ['repeated relations', 'family,owner,family']
      ])('should normalize %s', async (_label, value) => {
        const query = await selectionOf(route, { include: value });

        expect(query.include).toEqual(['family', 'owner']);
      });

      it('should keep one relation once', async () => {
        const query = await selectionOf(route, { include: 'family,family' });

        expect(query.include).toEqual(['family']);
      });

      it.each([
        ['an unknown relation', 'seeds'],
        ['a relation in the wrong case', 'Family'],
        ['an empty list', ''],
        ['a nested object', { family: 'x' }]
      ])('should reject %s at include', async (_label, value) => {
        const errors = await selectionErrorsOf(route, { include: value });

        expect(Object.keys(errors)).toEqual(['include']);
      });
    });

    describe('error messages', () => {
      it.each([
        ['an unknown field', { fields: { things: SENTINEL } }],
        ['an unknown relation', { include: SENTINEL }],
        ['a fieldset sent as text', { fields: SENTINEL }]
      ])('should not echo the value for %s', async (_label, query) => {
        const errors = await selectionErrorsOf(route, query);

        for (const message of Object.values(errors)) {
          expect(message).not.toContain(SENTINEL);
        }
      });
    });
  }
);

describe('pagination by cursor', () => {
  const numberCursor = z
    .string()
    .regex(/^n\d+$/)
    .transform((text) => Number(text.slice(1)));
  const listByCursorRequest = {
    query: listQuerySchema({
      filter: { owner: identifierField() },
      sortableKeys: ['name'],
      pagination: cursorPaginationSchema(numberCursor)
    })
  } satisfies RequestSchemas;

  const validated = async (pagination?: Query) => {
    const { res } = buildResponse();
    const error = await runWithValidation(
      listByCursorRequest,
      buildRequest({ query: pagination === undefined ? {} : { pagination } }),
      res
    );

    return { res, error };
  };

  const paginationOf = async (pagination?: Query) => {
    const { res, error } = await validated(pagination);
    expect(error).toBeUndefined();

    return getValidatedRequest(res, listByCursorRequest).query.pagination;
  };

  it('should give the default page size and no cursor when absent', async () => {
    expect(await paginationOf()).toEqual({
      limit: LIST_LIMITS.defaultPageSize
    });
  });

  it('should decode the cursor with the given schema', async () => {
    expect(await paginationOf({ limit: '1', cursor: 'n42' })).toEqual({
      limit: 1,
      cursor: 42
    });
  });

  it('should accept the maximum page size', async () => {
    expect(
      await paginationOf({ limit: String(LIST_LIMITS.maxPageSize) })
    ).toEqual({ limit: LIST_LIMITS.maxPageSize });
  });

  it.each([
    ['limit', '0'],
    ['limit', '2.5'],
    ['limit', String(LIST_LIMITS.maxPageSize + 1)],
    ['cursor', '42'],
    ['page', '2']
  ])('should reject %s %j', async (key, value) => {
    const { error } = await validated({ [key]: value });

    expect(error).toBeInstanceOf(HttpError);
    expect(Object.keys((error as HttpError).errors ?? {})).toEqual([
      `pagination.${key}`
    ]);
  });
});

describe('readQuerySchema', () => {
  const readOnlyFieldsRequest = {
    query: readQuerySchema({ fields: fieldsetSchema('things', THING_FIELDS) })
  } satisfies RequestSchemas;

  it.each(['include', 'foo'])(
    'should reject the undeclared key %s',
    async (key) => {
      const error = await runWithValidation(
        readOnlyFieldsRequest,
        buildRequest({ query: { [key]: 'family' } }),
        buildResponse().res
      );

      expect((error as HttpError).errors).toEqual({ [key]: UNKNOWN_FIELD });
    }
  );
});
