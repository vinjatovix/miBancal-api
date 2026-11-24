import {
  listPlantInstancesRequest,
  placePlantInstanceRequest,
  updatePlantInstanceRequest
} from '../../../../../src/apps/agroApi/controllers/PlantInstances/requestSchemas.js';
import type { RequestSchemas } from '../../../../../src/apps/agroApi/middlewares/validateRequest.js';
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

const UNKNOWN_FIELD = 'Unknown field';
const MALFORMED_DAYS = ['2026-03-01T08:00:00Z', '2026-02-30', '2026-3-1'];

describe('plant instance request schemas', () => {
  const cropId = '33333333-3333-4333-8333-333333333333';
  const placement = {
    id: cropId,
    bedId: '11111111-1111-4111-8111-111111111111',
    plantId: '22222222-2222-4222-8222-222222222222'
  };

  describe('single placement', () => {
    it.each(['2026-03-01', '2099-06-05'])(
      'accepts the sowing day %s',
      async (sownAt) => {
        await expect(
          validate(placePlantInstanceRequest, {
            body: { ...placement, sownAt }
          })
        ).resolves.toBeUndefined();
      }
    );

    it('refuses a placement without a sowing day', async () => {
      const errors = await errorsOf(placePlantInstanceRequest, {
        body: placement
      });

      expect(errors).toHaveProperty(['sownAt']);
    });

    it.each(MALFORMED_DAYS)(
      'refuses the malformed sowing day %s',
      async (sownAt) => {
        const errors = await errorsOf(placePlantInstanceRequest, {
          body: { ...placement, sownAt }
        });

        expect(errors).toHaveProperty(['sownAt']);
      }
    );

    it.each(['plantedAt', 'transplantedAt', 'transplants'])(
      'refuses the %s field',
      async (field) => {
        const errors = await errorsOf(placePlantInstanceRequest, {
          body: { ...placement, sownAt: '2026-03-01', [field]: '2026-03-01' }
        });

        expect(errors).toEqual({ [field]: UNKNOWN_FIELD });
      }
    );
  });

  describe('single update', () => {
    const params = { id: cropId };

    it('accepts an update without a sowing day', async () => {
      await expect(
        validate(updatePlantInstanceRequest, {
          params,
          body: { notes: 'Thinned' }
        })
      ).resolves.toBeUndefined();
    });

    it('accepts a corrected sowing day', async () => {
      await expect(
        validate(updatePlantInstanceRequest, {
          params,
          body: { sownAt: '2026-03-01' }
        })
      ).resolves.toBeUndefined();
    });

    it('refuses to clear the sowing day', async () => {
      const errors = await errorsOf(updatePlantInstanceRequest, {
        params,
        body: { sownAt: null }
      });

      expect(errors).toHaveProperty(['sownAt']);
    });

    it.each(MALFORMED_DAYS)(
      'refuses the malformed sowing day %s',
      async (sownAt) => {
        const errors = await errorsOf(updatePlantInstanceRequest, {
          params,
          body: { sownAt }
        });

        expect(errors).toHaveProperty(['sownAt']);
      }
    );

    it.each(['plantedAt', 'transplantedAt', 'transplants'])(
      'refuses the %s field',
      async (field) => {
        const errors = await errorsOf(updatePlantInstanceRequest, {
          params,
          body: { [field]: '2026-03-01' }
        });

        expect(errors).toEqual({ [field]: UNKNOWN_FIELD });
      }
    );
  });

  describe('listing', () => {
    it.each(['asc', 'desc'])(
      'accepts sorting by sowing day %s',
      async (order) => {
        await expect(
          validate(listPlantInstancesRequest, {
            query: { sort: { sownAt: order } }
          })
        ).resolves.toBeUndefined();
      }
    );

    it('refuses sorting by the removed planting date', async () => {
      const errors = await errorsOf(listPlantInstancesRequest, {
        query: { sort: { plantedAt: 'asc' } }
      });

      expect(errors).toHaveProperty(['sort.plantedAt'], UNKNOWN_FIELD);
    });
  });
});
