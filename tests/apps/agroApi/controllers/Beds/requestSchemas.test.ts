import httpStatus from 'http-status';

import {
  copyBedRequest,
  createBedRequest,
  deleteBedRequest,
  getBedByIdRequest,
  handOverBedRequest,
  listBedsRequest,
  updateBedRequest
} from '../../../../../src/apps/agroApi/controllers/Beds/requestSchemas.js';
import {
  getValidatedRequest,
  type RequestSchemas,
  type ValidatedRequest
} from '../../../../../src/apps/agroApi/middlewares/validateRequest.js';
import { REQUEST_LIMITS } from '../../../../../src/apps/agroApi/shared/requestSchemas.js';
import { BED_ENVIRONMENTS } from '../../../../../src/Contexts/Agro/Beds/domain/valueObjects/BedEnvironment.js';
import { BED_TYPES } from '../../../../../src/Contexts/Agro/Beds/domain/valueObjects/BedType.js';
import { HttpError } from '../../../../../src/shared/errors/index.js';
import { random } from '../../../../Contexts/shared/fixtures/random.js';
import {
  buildRequest,
  buildResponse,
  runWithValidation
} from '../../shared/fixtures/httpFakes.js';
import {
  buildClassifiedCreateBedBody,
  buildCreateBedBody,
  buildUpdateBedBody,
  INVALID_CLASSIFICATION_VALUES
} from './fixtures/bedBodies.js';

type RequestParts = Parameters<typeof buildRequest>[0];

const UNKNOWN_FIELD = 'Unknown field';

const SENTINEL = 'zz-sentinel-7b1d';

const DIMENSIONS = ['width', 'height', 'depth'];

type InvalidCase = [string, Record<string, unknown>, string];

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

/** Runs a valid request and returns the parts the controller would read. */
const parsedOf = async <S extends RequestSchemas>(
  schemas: S,
  parts: RequestParts
): Promise<ValidatedRequest<S>> => {
  const { res } = buildResponse();
  const error = await runWithValidation(schemas, buildRequest(parts), res);
  expect(error).toBeUndefined();

  return getValidatedRequest(res, schemas);
};

const bedParams = () => ({ id: random.uuid() });

describe('Bed requestSchemas', () => {
  describe('createBedRequest', () => {
    it('should accept a valid body and trim the name', async () => {
      const body = buildCreateBedBody({ name: '  Raised bed  ' });

      const parsed = await parsedOf(createBedRequest, { body });

      expect(parsed.body).toEqual({ ...body, name: 'Raised bed' });
    });

    it.each<InvalidCase>([
      ['an empty name', { name: '' }, 'name'],
      ['a blank name', { name: '   ' }, 'name'],
      [
        'a name too long',
        { name: 'x'.repeat(REQUEST_LIMITS.shortText + 1) },
        'name'
      ],
      ['a null name', { name: null }, 'name'],
      ['an id that is not a UUID', { id: 'bed-1' }, 'id'],
      ['a null locationId', { locationId: null }, 'locationId'],
      [
        'a locationId that is not a UUID',
        { locationId: 'loc-1' },
        'locationId'
      ],
      ...DIMENSIONS.flatMap((field): InvalidCase[] => [
        [`a zero ${field}`, { [field]: 0 }, field],
        [`a negative ${field}`, { [field]: -1 }, field],
        [`a numeric string ${field}`, { [field]: '1.5' }, field],
        [`a null ${field}`, { [field]: null }, field]
      ])
    ])('should reject %s', async (_label, overrides, field) => {
      const errors = await errorsOf(createBedRequest, {
        body: buildCreateBedBody(overrides)
      });

      expect(Object.keys(errors)).toEqual([field]);
    });

    it.each(['userId', 'plantInstances', 'unexpected'])(
      'should report %s as an unknown field',
      async (key) => {
        const errors = await errorsOf(createBedRequest, {
          body: buildCreateBedBody({ [key]: [] })
        });

        expect(errors).toEqual({ [key]: UNKNOWN_FIELD });
      }
    );

    it('should report one error per missing field for an empty body', async () => {
      const errors = await errorsOf(createBedRequest, { body: {} });

      expect(Object.keys(errors).sort((a, b) => a.localeCompare(b))).toEqual(
        ['depth', 'height', 'id', 'locationId', 'name', 'width'].sort((a, b) =>
          a.localeCompare(b)
        )
      );
    });

    it('should report a query key as an unknown field', async () => {
      const errors = await errorsOf(createBedRequest, {
        query: { x: '1' },
        body: buildCreateBedBody()
      });

      expect(errors).toEqual({ x: UNKNOWN_FIELD });
    });

    it('should not echo the submitted values', async () => {
      const errors = await errorsOf(createBedRequest, {
        body: buildCreateBedBody({
          id: SENTINEL,
          name: 'x'.repeat(REQUEST_LIMITS.shortText) + SENTINEL,
          width: SENTINEL
        })
      });

      for (const message of Object.values(errors)) {
        expect(message).not.toContain(SENTINEL);
      }
    });
  });

  describe.each([
    ['listBedsRequest', listBedsRequest, {}],
    ['getBedByIdRequest', getBedByIdRequest, { params: bedParams() }],
    ['deleteBedRequest', deleteBedRequest, { params: bedParams() }]
  ])('%s', (_name, schemas: RequestSchemas, parts: RequestParts) => {
    it('should accept a request without body', async () => {
      const error = await validate(schemas, parts);

      expect(error).toBeUndefined();
    });

    it('should report a query key as an unknown field', async () => {
      const errors = await errorsOf(schemas, { ...parts, query: { x: '1' } });

      expect(errors).toEqual({ x: UNKNOWN_FIELD });
    });

    it('should report a body field as an unknown field', async () => {
      const errors = await errorsOf(schemas, {
        ...parts,
        body: { name: 'Bed' }
      });

      expect(errors).toEqual({ name: UNKNOWN_FIELD });
    });
  });

  describe('listBedsRequest query', () => {
    it.each([
      ['plantInstances', { include: 'plantInstances' }],
      ['location', { include: 'location' }],
      ['plantInstances,location', { include: 'plantInstances,location' }],
      ['location,plantInstances', { include: 'location,plantInstances' }],
      ['filter.locationId', { filter: { locationId: random.uuid() } }],
      [
        'filter.locationId.eq',
        { filter: { locationId: { eq: random.uuid() } } }
      ],
      ['filter[locationId]', { 'filter[locationId]': random.uuid() }],
      ['filter[locationId][eq]', { 'filter[locationId][eq]': random.uuid() }]
    ])('accepts valid query with %s', async (_label, query) => {
      const parsed = await parsedOf(listBedsRequest, { query });

      expect(parsed.query).toEqual(query);
    });

    it.each([
      ['invalid include', { include: 'crops' }, 'include'],
      ['empty include', { include: '' }, 'include'],
      [
        'non-UUID filter[locationId]',
        { 'filter[locationId]': 'not-a-uuid' },
        'filter[locationId]'
      ]
    ])('rejects %s', async (_label, query, field) => {
      const errors = await errorsOf(listBedsRequest, { query });

      expect(Object.keys(errors)).toEqual([field]);
    });
  });

  describe('getBedByIdRequest query', () => {
    it.each([
      ['plantInstances', { include: 'plantInstances' }],
      ['location', { include: 'location' }],
      ['plantInstances,location', { include: 'plantInstances,location' }],
      ['location,plantInstances', { include: 'location,plantInstances' }]
    ])('accepts valid include query with %s', async (_label, query) => {
      const parsed = await parsedOf(getBedByIdRequest, {
        params: bedParams(),
        query
      });

      expect(parsed.query).toEqual(query);
    });

    it('rejects invalid include', async () => {
      const errors = await errorsOf(getBedByIdRequest, {
        params: bedParams(),
        query: { include: 'invalid' }
      });

      expect(Object.keys(errors)).toEqual(['include']);
    });
  });

  describe.each([
    ['getBedByIdRequest', getBedByIdRequest],
    ['updateBedRequest', updateBedRequest],
    ['deleteBedRequest', deleteBedRequest]
  ])('%s params', (_name, schemas: RequestSchemas) => {
    it('should reject an id that is not a UUID', async () => {
      const errors = await errorsOf(schemas, {
        params: { id: 'not-a-uuid' },
        body: {}
      });

      expect(Object.keys(errors)).toEqual(['id']);
    });
  });

  describe('updateBedRequest', () => {
    it.each([
      ['an empty body', {}],
      ['only the name', { name: 'Bed' }],
      ['only the depth', { depth: 40 }],
      ['every field', buildUpdateBedBody()],
      ['a valid position', { position: { x: 10, y: -20 } }],
      ['a null position', { position: null }],
      ['a valid rotation at lower bound', { rotation: 0 }],
      ['a valid rotation at upper bound', { rotation: 359 }]
    ])('should accept %s', async (_label, body) => {
      const parsed = await parsedOf(updateBedRequest, {
        params: bedParams(),
        body
      });

      expect(parsed.body).toEqual(body);
    });

    it('should trim the name', async () => {
      const parsed = await parsedOf(updateBedRequest, {
        params: bedParams(),
        body: { name: '  Bed  ' }
      });

      expect(parsed.body).toEqual({ name: 'Bed' });
    });

    it.each<InvalidCase>([
      ['a null name', { name: null }, 'name'],
      ['a blank name', { name: '  ' }, 'name'],
      ['a null locationId', { locationId: null }, 'locationId'],
      [
        'an Infinity position x',
        { position: { x: Infinity, y: 10 } },
        'position'
      ],
      [
        '-Infinity position x',
        { position: { x: -Infinity, y: 10 } },
        'position'
      ],
      ['a NaN position x', { position: { x: Number.NaN, y: 10 } }, 'position'],
      [
        'an Infinity position y',
        { position: { x: 10, y: Infinity } },
        'position'
      ],
      [
        '-Infinity position y',
        { position: { x: 10, y: -Infinity } },
        'position'
      ],
      ['a NaN position y', { position: { x: 10, y: Number.NaN } }, 'position'],
      ['a negative rotation', { rotation: -1 }, 'rotation'],
      ['a rotation above 359', { rotation: 360 }, 'rotation'],
      ['a non-integer rotation', { rotation: 45.5 }, 'rotation'],
      ...DIMENSIONS.flatMap((field): InvalidCase[] => [
        [`a null ${field}`, { [field]: null }, field],
        [`a zero ${field}`, { [field]: 0 }, field]
      ])
    ])('should reject %s', async (_label, body, field) => {
      const errors = await errorsOf(updateBedRequest, {
        params: bedParams(),
        body
      });

      expect(Object.keys(errors)).toEqual([field]);
    });

    it.each(['plantInstances', 'userId', 'id'])(
      'should report %s as an unknown field',
      async (key) => {
        const errors = await errorsOf(updateBedRequest, {
          params: bedParams(),
          body: { [key]: [] }
        });

        expect(errors).toEqual({ [key]: UNKNOWN_FIELD });
      }
    );

    it('should report a query key as an unknown field', async () => {
      const errors = await errorsOf(updateBedRequest, {
        params: bedParams(),
        query: { x: '1' },
        body: {}
      });

      expect(errors).toEqual({ x: UNKNOWN_FIELD });
    });
  });

  describe('environment and bed type', () => {
    describe('createBedRequest', () => {
      it.each(BED_ENVIRONMENTS)(
        'should accept the %s environment',
        async (environment) => {
          const body = buildCreateBedBody({ environment });

          const parsed = await parsedOf(createBedRequest, { body });

          expect(parsed.body).toEqual(body);
        }
      );

      it.each(BED_TYPES)('should accept the %s type', async (bedType) => {
        const body = buildCreateBedBody({ bedType });

        const parsed = await parsedOf(createBedRequest, { body });

        expect(parsed.body).toEqual(body);
      });

      it('should accept both attributes together', async () => {
        const body = buildClassifiedCreateBedBody();

        const parsed = await parsedOf(createBedRequest, { body });

        expect(parsed.body).toEqual(body);
      });

      it('should accept a body without either attribute', async () => {
        const parsed = await parsedOf(createBedRequest, {
          body: buildCreateBedBody()
        });

        expect(parsed.body).not.toHaveProperty('environment');
        expect(parsed.body).not.toHaveProperty('bedType');
      });

      it.each(INVALID_CLASSIFICATION_VALUES)(
        'should reject %s',
        async (_label, field, value) => {
          const errors = await errorsOf(createBedRequest, {
            body: buildCreateBedBody({ [field]: value })
          });

          expect(Object.keys(errors)).toEqual([field]);
        }
      );

      it.each(['environment', 'bedType'])(
        'should reject a null %s, as there is nothing to clear yet',
        async (field) => {
          const errors = await errorsOf(createBedRequest, {
            body: buildCreateBedBody({ [field]: null })
          });

          expect(Object.keys(errors)).toEqual([field]);
        }
      );
    });

    describe('updateBedRequest', () => {
      it.each([
        ...BED_ENVIRONMENTS.map((environment) => ({ environment })),
        ...BED_TYPES.map((bedType) => ({ bedType })),
        { environment: null },
        { bedType: null },
        { environment: 'indoor', bedType: null },
        { name: 'Bed' }
      ])('should accept %o', async (body) => {
        const parsed = await parsedOf(updateBedRequest, {
          params: bedParams(),
          body
        });

        expect(parsed.body).toEqual(body);
      });

      it.each(INVALID_CLASSIFICATION_VALUES)(
        'should reject %s',
        async (_label, field, value) => {
          const errors = await errorsOf(updateBedRequest, {
            params: bedParams(),
            body: { [field]: value }
          });

          expect(Object.keys(errors)).toEqual([field]);
        }
      );
    });

    describe('handOverBedRequest', () => {
      const handover = {
        locationId: random.uuid(),
        handedOverAt: '2026-05-12'
      };

      it('accepts a garden and a day', async () => {
        const parsed = await parsedOf(handOverBedRequest, {
          params: bedParams(),
          body: handover
        });

        expect(parsed.body).toEqual(handover);
      });

      it.each([
        ['no garden', 'locationId', { locationId: undefined }],
        ['a garden set to null', 'locationId', { locationId: null }],
        ['no day', 'handedOverAt', { handedOverAt: undefined }],
        [
          'an instant as the day',
          'handedOverAt',
          { handedOverAt: '2026-05-12T10:00:00Z' }
        ],
        ['a position', 'position', { position: { x: 0, y: 0 } }],
        ['a rotation', 'rotation', { rotation: 90 }]
      ])('refuses %s', async (_label, field, change) => {
        const errors = await errorsOf(handOverBedRequest, {
          params: bedParams(),
          body: { ...handover, ...change }
        });

        expect(errors).toHaveProperty([field]);
      });
    });

    describe('copyBedRequest', () => {
      const buildCopies = (count: number) =>
        Array.from({ length: count }, (_, i) => ({
          id: random.uuid(),
          position: { x: i * 100, y: 0 }
        }));

      it.each([1, 20])(
        'accepts %i copies with valid payload',
        async (count) => {
          const body = {
            includeCrops: true,
            copies: buildCopies(count)
          };

          const parsed = await parsedOf(copyBedRequest, {
            params: bedParams(),
            body
          });

          expect(parsed.body).toEqual(body);
        }
      );

      it.each([true, false])('accepts sownHere as %s', async (sownHere) => {
        const { body } = await parsedOf(copyBedRequest, {
          params: bedParams(),
          body: { includeCrops: true, sownHere, copies: buildCopies(1) }
        });

        expect(body).toMatchObject({ sownHere });
      });

      it.each([null, 'true'])('rejects sownHere as %p', async (sownHere) => {
        const errors = await errorsOf(copyBedRequest, {
          params: bedParams(),
          body: { includeCrops: true, sownHere, copies: buildCopies(1) }
        });

        expect(Object.keys(errors)).toEqual(['sownHere']);
      });

      it.each([0, 21])('rejects %i copies', async (count) => {
        const errors = await errorsOf(copyBedRequest, {
          params: bedParams(),
          body: {
            includeCrops: false,
            copies: buildCopies(count)
          }
        });

        expect(errors.copies).toBeDefined();
      });

      it('rejects duplicate copy ids', async () => {
        const duplicateId = random.uuid();
        const errors = await errorsOf(copyBedRequest, {
          params: bedParams(),
          body: {
            includeCrops: false,
            copies: [
              { id: duplicateId, position: { x: 0, y: 0 } },
              { id: duplicateId, position: { x: 100, y: 0 } }
            ]
          }
        });

        expect(errors.copies).toBeDefined();
      });

      it('rejects copy id that is not a uuid', async () => {
        const errors = await errorsOf(copyBedRequest, {
          params: bedParams(),
          body: {
            includeCrops: false,
            copies: [{ id: 'not-a-uuid', position: { x: 0, y: 0 } }]
          }
        });

        expect(errors['copies.0.id']).toBeDefined();
      });

      it.each([
        ['missing position', { id: random.uuid() }, 'copies.0.position'],
        [
          'x is infinite',
          { id: random.uuid(), position: { x: Infinity, y: 0 } },
          'copies.0.position.x'
        ],
        [
          'y is infinite',
          { id: random.uuid(), position: { x: 0, y: -Infinity } },
          'copies.0.position.y'
        ],
        [
          'x is NaN',
          { id: random.uuid(), position: { x: Number.NaN, y: 0 } },
          'copies.0.position.x'
        ]
      ])('rejects copy when %s', async (_label, copy, expectedErrorField) => {
        const errors = await errorsOf(copyBedRequest, {
          params: bedParams(),
          body: {
            includeCrops: false,
            copies: [copy]
          }
        });

        expect(errors[expectedErrorField]).toBeDefined();
      });

      it.each([
        [
          'missing includeCrops',
          { copies: [{ id: random.uuid(), position: { x: 0, y: 0 } }] }
        ],
        [
          'non-boolean includeCrops',
          {
            includeCrops: 'true',
            copies: [{ id: random.uuid(), position: { x: 0, y: 0 } }]
          }
        ]
      ])('rejects %s', async (_label, body) => {
        const errors = await errorsOf(copyBedRequest, {
          params: bedParams(),
          body
        });

        expect(errors.includeCrops).toBeDefined();
      });

      it.each([
        [
          'rotation in copy',
          {
            includeCrops: false,
            copies: [
              { id: random.uuid(), position: { x: 0, y: 0 }, rotation: 90 }
            ]
          },
          'copies.0.rotation'
        ],
        [
          'unknown field in copy',
          {
            includeCrops: false,
            copies: [
              { id: random.uuid(), position: { x: 0, y: 0 }, extra: 'val' }
            ]
          },
          'copies.0.extra'
        ],
        [
          'unknown field at root',
          {
            includeCrops: false,
            copies: [{ id: random.uuid(), position: { x: 0, y: 0 } }],
            unexpected: 'field'
          },
          'unexpected'
        ]
      ])('rejects %s', async (_label, body, expectedErrorField) => {
        const errors = await errorsOf(copyBedRequest, {
          params: bedParams(),
          body
        });

        expect(errors[expectedErrorField]).toBeDefined();
      });

      it('rejects route id that is not a uuid', async () => {
        const errors = await errorsOf(copyBedRequest, {
          params: { id: 'invalid-id' },
          body: {
            includeCrops: false,
            copies: [{ id: random.uuid(), position: { x: 0, y: 0 } }]
          }
        });

        expect(errors.id).toBeDefined();
      });
    });
  });
});
