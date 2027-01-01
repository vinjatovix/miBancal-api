import {
  deletePlantInstanceRequest,
  getPlantInstanceByIdRequest,
  listCropHistoryRequest,
  listPlantInstancesRequest,
  placePlantInstanceRequest,
  updatePlantInstanceRequest
} from '../../../../../src/apps/agroApi/controllers/PlantInstances/requestSchemas.js';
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

const validated = async (
  schemas: RequestSchemas,
  parts: RequestParts
): Promise<Record<string, unknown>> => {
  const { res } = buildResponse();

  await expect(
    runWithValidation(schemas, buildRequest(parts), res)
  ).resolves.toBeUndefined();

  return getValidatedRequest(res, schemas);
};

const parsedQuery = async (
  schemas: RequestSchemas,
  parts: RequestParts
): Promise<unknown> => (await validated(schemas, parts)).query;

const parsedBody = async (
  schemas: RequestSchemas,
  parts: RequestParts
): Promise<unknown> => (await validated(schemas, parts)).body;

const UNKNOWN_FIELD = 'Unknown field';
const CROP_ID = '0b5d1c3e-8f1a-4c2b-9d3e-7a6b5c4d3e2f';
const OTHER_ID = '6f1e2d3c-4b5a-4968-8776-5a4b3c2d1e0f';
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

    it.each(['plantedAt', 'transplantedAt', 'transplants', 'arrival'])(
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

    it.each(['plantedAt', 'transplantedAt', 'transplants', 'arrival'])(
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

  describe('seed source and germination', () => {
    const SEED_LOT_ID = '55555555-5555-4555-8555-555555555555';
    const HOLE_ID = '66666666-6666-4666-8666-666666666666';
    const sowing = { ...placement, sownAt: '2026-03-01' };
    const params = { id: cropId };

    it('accepts a seed lot and a hole when sowing', async () => {
      await expect(
        validate(placePlantInstanceRequest, {
          body: { ...sowing, seedLotId: SEED_LOT_ID, holeId: HOLE_ID }
        })
      ).resolves.toBeUndefined();
    });

    it.each([
      [
        'a placement with true',
        placePlantInstanceRequest,
        { body: sowing },
        true
      ],
      [
        'a placement with false',
        placePlantInstanceRequest,
        { body: sowing },
        false
      ],
      [
        'an update with true',
        updatePlantInstanceRequest,
        { params, body: {} },
        true
      ],
      [
        'an update with false',
        updatePlantInstanceRequest,
        { params, body: {} },
        false
      ]
    ])('accepts sownHere in %s', async (_desc, request, valid, sownHere) => {
      await expect(
        validate(request, { ...valid, body: { ...valid.body, sownHere } })
      ).resolves.toBeUndefined();
    });

    it.each([
      ['a placement', placePlantInstanceRequest, { body: sowing }, null],
      ['a placement', placePlantInstanceRequest, { body: sowing }, 'true'],
      ['a placement', placePlantInstanceRequest, { body: sowing }, 1],
      ['an update', updatePlantInstanceRequest, { params, body: {} }, null],
      ['an update', updatePlantInstanceRequest, { params, body: {} }, 'true'],
      ['an update', updatePlantInstanceRequest, { params, body: {} }, 1]
    ])(
      'refuses sownHere as %p in %s',
      async (_case, request, valid, sownHere) => {
        const errors = await errorsOf(request, {
          ...valid,
          body: { ...valid.body, sownHere }
        });

        expect(Object.keys(errors)).toEqual(['sownHere']);
      }
    );

    it.each(['seedLotId', 'holeId'])(
      'refuses a %s that is not a UUID when sowing',
      async (field) => {
        const errors = await errorsOf(placePlantInstanceRequest, {
          body: { ...sowing, [field]: 'hole-1' }
        });

        expect(Object.keys(errors)).toEqual([field]);
      }
    );

    it.each([
      [{ seedLotId: SEED_LOT_ID }],
      [{ seedLotId: null }],
      [{ germinatedAt: '2026-03-09' }],
      [{ germinatedAt: null }]
    ])('accepts the update %p', async (body) => {
      await expect(
        validate(updatePlantInstanceRequest, { params, body })
      ).resolves.toBeUndefined();
    });

    it('refuses any hole on an update', async () => {
      const errors = await errorsOf(updatePlantInstanceRequest, {
        params,
        body: { holeId: HOLE_ID }
      });

      expect(errors).toEqual({ holeId: 'cannot be changed after sowing' });
    });

    it.each(MALFORMED_DAYS)(
      'refuses the malformed germination day %s',
      async (germinatedAt) => {
        const errors = await errorsOf(updatePlantInstanceRequest, {
          params,
          body: { germinatedAt }
        });

        expect(Object.keys(errors)).toEqual(['germinatedAt']);
      }
    );
  });

  describe('bought seedling on a single placement', () => {
    const sowing = { ...placement, sownAt: '2026-03-25' };

    it.each([
      { plantedAt: '2026-05-10' },
      { plantedAt: '2026-05-10', sownAtEstimated: true },
      { plantedAt: '2026-05-10', sownAtEstimated: false }
    ])('accepts the record %o', async (boughtSeedling) => {
      await expect(
        validate(placePlantInstanceRequest, {
          body: { ...sowing, boughtSeedling }
        })
      ).resolves.toBeUndefined();
    });

    it.each([{}, { sownAtEstimated: true }, { plantedAt: '2026-5-10' }])(
      'refuses the record %o on the planting day',
      async (boughtSeedling) => {
        const errors = await errorsOf(placePlantInstanceRequest, {
          body: { ...sowing, boughtSeedling }
        });

        expect(errors).toHaveProperty(['boughtSeedling.plantedAt']);
      }
    );

    it('refuses a cleared estimated flag', async () => {
      const errors = await errorsOf(placePlantInstanceRequest, {
        body: {
          ...sowing,
          boughtSeedling: { plantedAt: '2026-05-10', sownAtEstimated: null }
        }
      });

      expect(errors).toHaveProperty(['boughtSeedling.sownAtEstimated']);
    });

    it('refuses an unknown field inside the record', async () => {
      const errors = await errorsOf(placePlantInstanceRequest, {
        body: {
          ...sowing,
          boughtSeedling: { plantedAt: '2026-05-10', price: '2' }
        }
      });

      expect(errors).toEqual({ 'boughtSeedling.price': UNKNOWN_FIELD });
    });

    it('refuses a cleared record', async () => {
      const errors = await errorsOf(placePlantInstanceRequest, {
        body: { ...sowing, boughtSeedling: null }
      });

      expect(errors).toHaveProperty(['boughtSeedling']);
    });
  });

  describe('nursery name of a bought seedling', () => {
    const params = { id: cropId };
    const recordOf = (nursery: unknown) => ({
      plantedAt: '2026-05-10',
      nursery
    });
    const placing = (nursery: unknown): RequestParts => ({
      body: {
        ...placement,
        sownAt: '2026-03-25',
        boughtSeedling: recordOf(nursery)
      }
    });
    const updating = (nursery: unknown): RequestParts => ({
      params,
      body: { boughtSeedling: recordOf(nursery) }
    });

    it('trims the name on a placement', async () => {
      await expect(
        parsedBody(placePlantInstanceRequest, placing('  Vivero del barrio '))
      ).resolves.toHaveProperty('boughtSeedling.nursery', 'Vivero del barrio');
    });

    it('trims the name on an update', async () => {
      await expect(
        parsedBody(updatePlantInstanceRequest, updating('  Vivero del barrio '))
      ).resolves.toHaveProperty('boughtSeedling.nursery', 'Vivero del barrio');
    });

    it.each(['v'.repeat(101), '', '   '])(
      'refuses the name "%s" on a placement and on an update',
      async (nursery) => {
        const placed = await errorsOf(
          placePlantInstanceRequest,
          placing(nursery)
        );
        const updated = await errorsOf(
          updatePlantInstanceRequest,
          updating(nursery)
        );

        expect(Object.keys(placed)).toEqual(['boughtSeedling.nursery']);
        expect(Object.keys(updated)).toEqual(['boughtSeedling.nursery']);
      }
    );

    it('accepts a cleared name on an update', async () => {
      await expect(
        parsedBody(updatePlantInstanceRequest, updating(null))
      ).resolves.toHaveProperty('boughtSeedling.nursery', null);
    });

    it('refuses a cleared name on a placement', async () => {
      const errors = await errorsOf(placePlantInstanceRequest, placing(null));

      expect(Object.keys(errors)).toEqual(['boughtSeedling.nursery']);
    });
  });

  describe('bought seedling on a single update', () => {
    const params = { id: cropId };

    it.each([
      null,
      {},
      { plantedAt: '2026-05-10' },
      { sownAtEstimated: false },
      { plantedAt: '2026-05-10', sownAtEstimated: true }
    ])('accepts the change %o', async (boughtSeedling) => {
      await expect(
        validate(updatePlantInstanceRequest, {
          params,
          body: { boughtSeedling }
        })
      ).resolves.toBeUndefined();
    });

    it('refuses a cleared estimated flag', async () => {
      const errors = await errorsOf(updatePlantInstanceRequest, {
        params,
        body: { boughtSeedling: { sownAtEstimated: null } }
      });

      expect(errors).toHaveProperty(['boughtSeedling.sownAtEstimated']);
    });

    it.each(MALFORMED_DAYS)(
      'refuses the malformed planting day %s',
      async (plantedAt) => {
        const errors = await errorsOf(updatePlantInstanceRequest, {
          params,
          body: { boughtSeedling: { plantedAt } }
        });

        expect(errors).toHaveProperty(['boughtSeedling.plantedAt']);
      }
    );

    it('refuses an unknown field inside the change', async () => {
      const errors = await errorsOf(updatePlantInstanceRequest, {
        params,
        body: { boughtSeedling: { price: '2' } }
      });

      expect(errors).toEqual({ 'boughtSeedling.price': UNKNOWN_FIELD });
    });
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

    it('parses the same parameters as before', async () => {
      await expect(
        parsedQuery(listPlantInstancesRequest, {
          query: {
            filter: { bedId: { eq: CROP_ID }, plantId: { eq: OTHER_ID } },
            sort: { sownAt: 'asc' },
            pagination: { page: '2', limit: '50' }
          }
        })
      ).resolves.toEqual({
        filter: { bedId: { eq: CROP_ID }, plantId: { eq: OTHER_ID } },
        sort: { sownAt: 'asc' },
        pagination: { page: 2, limit: 50 }
      });
    });

    it.each(['bedId', 'plantId'])(
      'parses a list of ids on %s',
      async (field) => {
        await expect(
          parsedQuery(listPlantInstancesRequest, {
            query: { filter: { [field]: { in: `${CROP_ID},${OTHER_ID}` } } }
          })
        ).resolves.toMatchObject({
          filter: { [field]: { in: [CROP_ID, OTHER_ID] } }
        });
      }
    );

    it('pages from the first page with 25 crops by default', async () => {
      await expect(
        parsedQuery(listPlantInstancesRequest, { query: {} })
      ).resolves.toEqual({ pagination: { page: 1, limit: 25 } });
    });

    it('accepts the thermal progress inclusion next to the other parameters', async () => {
      await expect(
        parsedQuery(listPlantInstancesRequest, {
          query: {
            filter: { bedId: { eq: CROP_ID } },
            include: 'thermalProgress'
          }
        })
      ).resolves.toMatchObject({ include: ['thermalProgress'] });
    });

    it.each([
      ['an unknown inclusion', { include: 'weather' }],
      ['an unknown filter field', { filter: { variety: { eq: 'x' } } }],
      ['an unknown operator', { filter: { bedId: { contains: CROP_ID } } }],
      [
        'two operators on one field',
        { filter: { bedId: { eq: CROP_ID, in: CROP_ID } } }
      ],
      ['an id that is not a uuid', { filter: { plantId: { eq: 'tomato' } } }],
      ['more than 100 per page', { pagination: { limit: '101' } }],
      ['sorting by the planting date', { sort: { plantedAt: 'asc' } }]
    ])('refuses %s', async (_case, query) => {
      const errors = await errorsOf(listPlantInstancesRequest, { query });

      expect(Object.keys(errors)).not.toHaveLength(0);
    });
  });

  describe('single removal', () => {
    const removal = (query: Record<string, unknown>): RequestParts => ({
      params: { id: CROP_ID },
      query
    });

    it.each([
      [{ reason: 'harvested', endedAt: '2026-09-15' }],
      [{ reason: 'dead' }],
      [{ reason: 'mistake' }],
      [{ reason: 'not_germinated' }],
      [{ reason: 'thinned' }],
      [{ reason: 'thinned', endedAt: '2026-09-15' }]
    ])('accepts %p', async (query) => {
      await expect(
        parsedQuery(deletePlantInstanceRequest, removal(query))
      ).resolves.toEqual(query);
    });

    it('requires a reason', async () => {
      const errors = await errorsOf(deletePlantInstanceRequest, removal({}));

      expect(Object.keys(errors)).toEqual(['reason']);
    });

    it.each(['eaten', 'handed_over'])(
      'refuses the reason %s',
      async (reason) => {
        const errors = await errorsOf(
          deletePlantInstanceRequest,
          removal({ reason })
        );

        expect(Object.keys(errors)).toEqual(['reason']);
      }
    );

    it.each(MALFORMED_DAYS)('refuses the end day %p', async (endedAt) => {
      const errors = await errorsOf(
        deletePlantInstanceRequest,
        removal({ reason: 'harvested', endedAt })
      );

      expect(Object.keys(errors)).toEqual(['endedAt']);
    });

    it.each(['mistake', 'not_germinated'])(
      'refuses an end day with the reason %s',
      async (reason) => {
        const errors = await errorsOf(
          deletePlantInstanceRequest,
          removal({ reason, endedAt: '2026-09-15' })
        );

        expect(Object.keys(errors)).toEqual(['endedAt']);
      }
    );

    it('refuses an unknown query parameter', async () => {
      const errors = await errorsOf(
        deletePlantInstanceRequest,
        removal({ reason: 'dead', growthStatus: 'dead' })
      );

      expect(errors).toHaveProperty('growthStatus', UNKNOWN_FIELD);
    });
  });

  describe('crop history', () => {
    const historyQuery = (
      query: Record<string, unknown>
    ): Record<string, unknown> => ({
      filter: { bedId: { eq: CROP_ID } },
      ...query
    });
    const history = (query: Record<string, unknown>): RequestParts => ({
      query: historyQuery(query)
    });

    it('parses every supported parameter', async () => {
      await expect(
        parsedQuery(listCropHistoryRequest, {
          query: {
            filter: {
              bedId: { in: `${CROP_ID},${OTHER_ID}` },
              occupiedOn: { gte: '2026-01-01', lte: '2026-12-31' },
              endReason: { in: 'harvested,transplanted' }
            },
            sort: { endedAt: 'asc' },
            pagination: { page: '2', limit: '100' }
          }
        })
      ).resolves.toEqual({
        filter: {
          bedId: { in: [CROP_ID, OTHER_ID] },
          occupiedOn: { gte: '2026-01-01', lte: '2026-12-31' },
          endReason: { in: ['harvested', 'transplanted'] }
        },
        sort: { endedAt: 'asc' },
        pagination: { page: 2, limit: 100 }
      });
    });

    it.each([{ gte: '2026-01-01' }, { lte: '2026-12-31' }])(
      'accepts a range with one bound %p',
      async (occupiedOn) => {
        await expect(
          parsedQuery(
            listCropHistoryRequest,
            history({ filter: { bedId: { eq: CROP_ID }, occupiedOn } })
          )
        ).resolves.toMatchObject({ filter: { occupiedOn } });
      }
    );

    it.each([
      'harvested',
      'dead',
      'mistake',
      'not_germinated',
      'thinned',
      'handed_over',
      'transplanted'
    ])('accepts the end reason %s', async (reason) => {
      await expect(
        parsedQuery(
          listCropHistoryRequest,
          history({
            filter: { bedId: { eq: CROP_ID }, endReason: { eq: reason } }
          })
        )
      ).resolves.toMatchObject({ filter: { endReason: { eq: reason } } });
    });

    it('accepts up to 500 per page to read a whole rotation window at once', async () => {
      await expect(
        parsedQuery(
          listCropHistoryRequest,
          history({ pagination: { limit: '500' } })
        )
      ).resolves.toMatchObject({ pagination: { page: 1, limit: 500 } });
    });

    it('requires the bed filter', async () => {
      const errors = await errorsOf(listCropHistoryRequest, { query: {} });

      expect(Object.keys(errors)).toEqual(['filter.bedId']);
    });

    it.each([
      [
        'a bed id that is not a uuid',
        { filter: { bedId: { eq: 'north' } } },
        'filter.bedId.eq'
      ],
      [
        'a day that is not a calendar day',
        {
          filter: {
            bedId: { eq: CROP_ID },
            occupiedOn: { gte: '2026-02-30' }
          }
        },
        'filter.occupiedOn.gte'
      ],
      [
        'a range that starts after it ends',
        {
          filter: {
            bedId: { eq: CROP_ID },
            occupiedOn: { gte: '2026-12-31', lte: '2026-01-01' }
          }
        },
        'filter.occupiedOn'
      ],
      [
        'an unknown end reason',
        { filter: { bedId: { eq: CROP_ID }, endReason: { eq: 'eaten' } } },
        'filter.endReason.eq'
      ],
      [
        'an unknown filter field',
        { filter: { bedId: { eq: CROP_ID }, plantId: { eq: OTHER_ID } } },
        'filter.plantId'
      ],
      [
        'sorting by another field',
        historyQuery({ sort: { sownAt: 'asc' } }),
        'sort.sownAt'
      ],
      [
        'more than 500 per page',
        historyQuery({ pagination: { limit: '501' } }),
        'pagination.limit'
      ]
    ])('refuses %s', async (_case, query, field) => {
      const errors = await errorsOf(listCropHistoryRequest, {
        query
      });

      expect(Object.keys(errors)).toEqual([field]);
    });
  });

  describe('single read', () => {
    it('parses the thermal progress inclusion', async () => {
      await expect(
        parsedQuery(getPlantInstanceByIdRequest, {
          params: { id: CROP_ID },
          query: { include: 'thermalProgress' }
        })
      ).resolves.toEqual({ include: ['thermalProgress'] });
    });

    it('leaves the inclusion out when it is not asked', async () => {
      await expect(
        parsedQuery(getPlantInstanceByIdRequest, { params: { id: CROP_ID } })
      ).resolves.toEqual({});
    });

    it('refuses an unknown inclusion', async () => {
      const errors = await errorsOf(getPlantInstanceByIdRequest, {
        params: { id: CROP_ID },
        query: { include: 'weather' }
      });

      expect(errors).toHaveProperty('include');
    });
  });
});
