import {
  createSeedLotRequest,
  listSeedLotsRequest,
  updateSeedLotRequest
} from '../../../../../src/apps/agroApi/controllers/SeedLots/requestSchemas.js';
import {
  getValidatedRequest,
  type RequestSchemas
} from '../../../../../src/apps/agroApi/middlewares/validateRequest.js';
import { HttpError } from '../../../../../src/shared/errors/index.js';
import {
  buildRequest,
  buildResponse,
  runWithValidation
} from '../../shared/fixtures/httpFakes.js';

type RequestParts = Parameters<typeof buildRequest>[0];

const SEED_LOT_ID = '0b7f1c2e-5d4a-4c1b-9f3e-2a6d8e1f4b70';
const PLANT_ID = '5f0c3a8e-1b2d-4e6f-8a9b-0c1d2e3f4a5b';
const params = { id: SEED_LOT_ID };

const newLot = { id: SEED_LOT_ID, plantId: PLANT_ID, origin: 'purchased' };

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

describe('seed lot request schemas', () => {
  describe('creation', () => {
    it.each([
      ['the required fields only', newLot],
      [
        'every field',
        {
          ...newLot,
          variety: 'Romana',
          supplier: 'Vivero',
          purchasedAt: '2026-02-14',
          harvestedAt: '2025-09-01',
          expiresAt: '2028-12-31',
          season: '2026',
          notes: 'Sobre abierto'
        }
      ],
      ['a lot saved from own plants', { ...newLot, origin: 'own' }],
      ['a lot from an exchange', { ...newLot, origin: 'exchange' }]
    ])('accepts %s', async (_label, body) => {
      await expect(
        validate(createSeedLotRequest, { body })
      ).resolves.toBeUndefined();
    });

    it.each(['quantity', 'remainingQuantity', 'stock'])(
      'refuses the quantity key %s',
      async (key) => {
        const errors = await errorsOf(createSeedLotRequest, {
          body: { ...newLot, [key]: 10 }
        });

        expect(errors).toHaveProperty(key);
      }
    );

    it.each([
      ['origin', { ...newLot, origin: 'gift' }],
      ['plantId', { ...newLot, plantId: 'lettuce' }],
      ['purchasedAt', { ...newLot, purchasedAt: '2026-02-30' }],
      ['variety', { ...newLot, variety: '   ' }],
      ['season', { ...newLot, season: 'x'.repeat(51) }],
      ['notes', { ...newLot, notes: 'x'.repeat(1001) }]
    ])('refuses a wrong %s', async (field, body) => {
      const errors = await errorsOf(createSeedLotRequest, { body });

      expect(errors).toHaveProperty(field);
    });

    it('requires the origin', async () => {
      const { origin: _origin, ...body } = newLot;

      const errors = await errorsOf(createSeedLotRequest, { body });

      expect(errors).toHaveProperty('origin');
    });
  });

  describe('update', () => {
    it('accepts a partial body that clears optional fields', async () => {
      await expect(
        validate(updateSeedLotRequest, {
          params,
          body: { supplier: null, expiresAt: '2029-06-30', notes: null }
        })
      ).resolves.toBeUndefined();
    });

    it('refuses a change of plant', async () => {
      const errors = await errorsOf(updateSeedLotRequest, {
        params,
        body: { plantId: PLANT_ID }
      });

      expect(errors).toHaveProperty('plantId');
    });

    it('refuses to clear the origin', async () => {
      const errors = await errorsOf(updateSeedLotRequest, {
        params,
        body: { origin: null }
      });

      expect(errors).toHaveProperty('origin');
    });

    it('refuses a quantity key', async () => {
      const errors = await errorsOf(updateSeedLotRequest, {
        params,
        body: { quantity: 3 }
      });

      expect(errors).toHaveProperty('quantity');
    });
  });

  describe('listing', () => {
    it('decodes the plant filter, sort and page', async () => {
      const { res } = buildResponse();

      await expect(
        runWithValidation(
          listSeedLotsRequest,
          buildRequest({
            query: {
              filter: { plantId: { eq: PLANT_ID } },
              sort: { createdAt: 'asc' },
              pagination: { page: '2', limit: '10' }
            }
          }),
          res
        )
      ).resolves.toBeUndefined();

      expect(getValidatedRequest(res, listSeedLotsRequest).query).toEqual({
        filter: { plantId: { eq: PLANT_ID } },
        sort: { createdAt: 'asc' },
        pagination: { page: 2, limit: 10 }
      });
    });

    it('refuses a filter on an undeclared field', async () => {
      const errors = await errorsOf(listSeedLotsRequest, {
        query: { filter: { origin: { eq: 'own' } } }
      });

      expect(Object.keys(errors).join()).toContain('origin');
    });
  });

  describe('the location of a listing', () => {
    it('accepts one location', async () => {
      await expect(
        validate(listSeedLotsRequest, {
          query: { filter: { locationId: { eq: SEED_LOT_ID } } }
        })
      ).resolves.toBeUndefined();
    });

    it.each([
      ['a list of locations', { in: SEED_LOT_ID }],
      ['an id that is not a UUID', { eq: 'garden' }]
    ])('refuses %s', async (_label, locationId) => {
      const errors = await errorsOf(listSeedLotsRequest, {
        query: { filter: { locationId } }
      });

      expect(Object.keys(errors).join()).toContain('locationId');
    });
  });
});
