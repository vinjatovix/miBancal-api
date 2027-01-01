import {
  batchPlacePlantInstancesBody,
  batchPlacePlantInstancesRequest,
  batchRemovePlantInstancesRequest,
  batchUpdatePlantInstancesRequest,
  handOverPlantInstancesRequest,
  MAX_CROP_BATCH_ITEMS,
  transplantPlantInstancesRequest
} from '../../../../../src/apps/agroApi/controllers/PlantInstances/requestSchemas.js';
import type { RequestSchemas } from '../../../../../src/apps/agroApi/middlewares/validateRequest.js';
import { HttpError } from '../../../../../src/shared/errors/index.js';
import {
  buildRequest,
  buildResponse,
  runWithValidation
} from '../../shared/fixtures/httpFakes.js';

const errorsOf = async (
  schemas: RequestSchemas,
  body: Record<string, unknown>
): Promise<Record<string, string>> => {
  const req = buildRequest({ body });
  const { res } = buildResponse();
  const error = await runWithValidation(schemas, req, res);

  expect(error).toBeInstanceOf(HttpError);
  expect((error as HttpError).statusCode).toBe(400);

  return (error as HttpError).errors ?? {};
};

describe('batchRequestSchemas', () => {
  const validBedId = '11111111-1111-4111-8111-111111111111';
  const validPlantId = '22222222-2222-4222-8222-222222222222';
  const validCropId1 = '33333333-3333-4333-8333-333333333333';
  const validCropId2 = '44444444-4444-4444-8444-444444444444';
  const sownAt = '2026-03-01';

  describe('batchPlacePlantInstancesRequest', () => {
    it('accepts valid batch place payload', async () => {
      const req = buildRequest({
        body: {
          bedId: validBedId,
          items: [
            {
              id: validCropId1,
              plantId: validPlantId,
              position: { x: 10, y: 20 },
              growthStatus: 'seeded',
              sownAt: '2026-03-01',
              variety: 'Cherry',
              notes: 'First row'
            },
            {
              id: validCropId2,
              plantId: validPlantId,
              sownAt: '2026-03-02'
            }
          ]
        }
      });
      const { res } = buildResponse();

      const error = await runWithValidation(
        batchPlacePlantInstancesRequest,
        req,
        res
      );

      expect(error).toBeUndefined();
    });

    it('rejects empty items array', async () => {
      const errors = await errorsOf(batchPlacePlantInstancesRequest, {
        bedId: validBedId,
        items: []
      });

      expect(errors).toHaveProperty('items');
    });

    it('rejects duplicate IDs within batch items', async () => {
      const errors = await errorsOf(batchPlacePlantInstancesRequest, {
        bedId: validBedId,
        items: [
          { id: validCropId1, plantId: validPlantId, sownAt },
          { id: validCropId1, plantId: validPlantId, sownAt }
        ]
      });

      expect(errors).toHaveProperty('items');
      expect(errors.items).toBe('Duplicate item IDs within batch');
    });

    it.each([
      [-1, 10, 'items.0.position.x'],
      [10, -1, 'items.0.position.y']
    ])('rejects negative coordinates (%i, %i)', async (x, y, fieldPath) => {
      const errors = await errorsOf(batchPlacePlantInstancesRequest, {
        bedId: validBedId,
        items: [
          {
            id: validCropId1,
            plantId: validPlantId,
            sownAt,
            position: { x, y }
          }
        ]
      });

      expect(errors).toHaveProperty([fieldPath]);
    });

    it('refuses an item without a sowing day naming the item', async () => {
      const errors = await errorsOf(batchPlacePlantInstancesRequest, {
        bedId: validBedId,
        items: [
          { id: validCropId1, plantId: validPlantId, sownAt },
          { id: validCropId2, plantId: validPlantId }
        ]
      });

      expect(errors).toHaveProperty(['items.1.sownAt']);
    });

    it.each(['2026-03-01T08:00:00Z', '2026-02-30', '2026-3-1'])(
      'refuses the malformed sowing day %s on an item',
      async (malformed) => {
        const errors = await errorsOf(batchPlacePlantInstancesRequest, {
          bedId: validBedId,
          items: [
            { id: validCropId1, plantId: validPlantId, sownAt: malformed }
          ]
        });

        expect(errors).toHaveProperty(['items.0.sownAt']);
      }
    );

    it.each(['plantedAt', 'transplantedAt', 'transplants', 'arrival'])(
      'refuses the %s field on an item',
      async (field) => {
        const errors = await errorsOf(batchPlacePlantInstancesRequest, {
          bedId: validBedId,
          items: [
            {
              id: validCropId1,
              plantId: validPlantId,
              sownAt,
              [field]: '2026-03-01'
            }
          ]
        });

        expect(errors).toEqual({ [`items.0.${field}`]: 'Unknown field' });
      }
    );

    it('accepts items with and without a bought-seedling record', async () => {
      const req = buildRequest({
        body: {
          bedId: validBedId,
          items: [
            { id: validCropId1, plantId: validPlantId, sownAt },
            {
              id: validCropId2,
              plantId: validPlantId,
              sownAt,
              boughtSeedling: {
                plantedAt: '2026-05-10',
                sownAtEstimated: true,
                nursery: 'Vivero del barrio'
              }
            }
          ]
        }
      });
      const { res } = buildResponse();

      await expect(
        runWithValidation(batchPlacePlantInstancesRequest, req, res)
      ).resolves.toBeUndefined();
    });

    it.each([{}, { sownAtEstimated: true }, { plantedAt: '2026-5-10' }])(
      'refuses the record %o on the item planting day',
      async (boughtSeedling) => {
        const errors = await errorsOf(batchPlacePlantInstancesRequest, {
          bedId: validBedId,
          items: [
            { id: validCropId1, plantId: validPlantId, sownAt, boughtSeedling }
          ]
        });

        expect(errors).toHaveProperty(['items.0.boughtSeedling.plantedAt']);
      }
    );

    it.each([
      [{ plantedAt: '2026-05-10', sownAtEstimated: null }, 'sownAtEstimated'],
      [{ plantedAt: '2026-05-10', price: '2' }, 'price'],
      [{ plantedAt: '2026-05-10', nursery: null }, 'nursery'],
      [{ plantedAt: '2026-05-10', nursery: '   ' }, 'nursery'],
      [{ plantedAt: '2026-05-10', nursery: 'v'.repeat(101) }, 'nursery']
    ])(
      'refuses the record %o on an item naming %s',
      async (boughtSeedling, field) => {
        const errors = await errorsOf(batchPlacePlantInstancesRequest, {
          bedId: validBedId,
          items: [
            { id: validCropId1, plantId: validPlantId, sownAt, boughtSeedling }
          ]
        });

        expect(errors).toHaveProperty([`items.0.boughtSeedling.${field}`]);
      }
    );

    it('refuses a cleared record on an item', async () => {
      const errors = await errorsOf(batchPlacePlantInstancesRequest, {
        bedId: validBedId,
        items: [
          {
            id: validCropId1,
            plantId: validPlantId,
            sownAt,
            boughtSeedling: null
          }
        ]
      });

      expect(errors).toHaveProperty(['items.0.boughtSeedling']);
    });

    it('leaves the growth status of an item unset when it is not sent', () => {
      const parsed = batchPlacePlantInstancesBody.parse({
        bedId: validBedId,
        items: [{ id: validCropId1, plantId: validPlantId, sownAt }]
      });

      expect(parsed.items[0]).not.toHaveProperty('growthStatus');
    });
  });

  describe('batchUpdatePlantInstancesRequest', () => {
    it('accepts valid batch update payload', async () => {
      const req = buildRequest({
        body: {
          items: [
            {
              id: validCropId1,
              version: 0,
              position: { x: 30, y: 40 },
              growthStatus: 'growing',
              variety: 'San Marzano',
              notes: 'Moved'
            },
            {
              id: validCropId2,
              version: 2
            }
          ]
        }
      });
      const { res } = buildResponse();

      const error = await runWithValidation(
        batchUpdatePlantInstancesRequest,
        req,
        res
      );

      expect(error).toBeUndefined();
    });

    it('rejects empty items array', async () => {
      const errors = await errorsOf(batchUpdatePlantInstancesRequest, {
        items: []
      });

      expect(errors).toHaveProperty('items');
    });

    it('rejects duplicate IDs within update batch', async () => {
      const errors = await errorsOf(batchUpdatePlantInstancesRequest, {
        items: [
          { id: validCropId1, version: 1 },
          { id: validCropId1, version: 1 }
        ]
      });

      expect(errors).toHaveProperty('items');
      expect(errors.items).toBe('Duplicate item IDs within batch');
    });

    it('rejects negative version number', async () => {
      const errors = await errorsOf(batchUpdatePlantInstancesRequest, {
        items: [{ id: validCropId1, version: -1 }]
      });

      expect(errors).toHaveProperty(['items.0.version']);
    });

    it.each([
      [-1, 10, 'items.0.position.x'],
      [10, -1, 'items.0.position.y']
    ])('rejects negative coordinates (%i, %i)', async (x, y, fieldPath) => {
      const errors = await errorsOf(batchUpdatePlantInstancesRequest, {
        items: [
          {
            id: validCropId1,
            version: 0,
            position: { x, y }
          }
        ]
      });

      expect(errors).toHaveProperty([fieldPath]);
    });

    it('accepts an item with a corrected sowing day', async () => {
      const req = buildRequest({
        body: { items: [{ id: validCropId1, version: 0, sownAt }] }
      });
      const { res } = buildResponse();

      await expect(
        runWithValidation(batchUpdatePlantInstancesRequest, req, res)
      ).resolves.toBeUndefined();
    });

    it('refuses to clear the sowing day of an item', async () => {
      const errors = await errorsOf(batchUpdatePlantInstancesRequest, {
        items: [{ id: validCropId1, version: 0, sownAt: null }]
      });

      expect(errors).toHaveProperty(['items.0.sownAt']);
    });

    it.each([
      null,
      {},
      { plantedAt: '2026-05-10' },
      { sownAtEstimated: false },
      { nursery: 'Vivero del barrio' },
      { nursery: null }
    ])('accepts the bought-seedling change %o on an item', async (change) => {
      const req = buildRequest({
        body: {
          items: [{ id: validCropId1, version: 0, boughtSeedling: change }]
        }
      });
      const { res } = buildResponse();

      await expect(
        runWithValidation(batchUpdatePlantInstancesRequest, req, res)
      ).resolves.toBeUndefined();
    });

    it.each([
      [{ plantedAt: '2026-5-10' }, 'plantedAt'],
      [{ sownAtEstimated: null }, 'sownAtEstimated'],
      [{ price: '2' }, 'price'],
      [{ nursery: '   ' }, 'nursery'],
      [{ nursery: 'v'.repeat(101) }, 'nursery']
    ])(
      'refuses the bought-seedling change %o on an item naming %s',
      async (change, field) => {
        const errors = await errorsOf(batchUpdatePlantInstancesRequest, {
          items: [{ id: validCropId1, version: 0, boughtSeedling: change }]
        });

        expect(errors).toHaveProperty([`items.0.boughtSeedling.${field}`]);
      }
    );

    it('refuses the arrival of an item', async () => {
      const errors = await errorsOf(batchUpdatePlantInstancesRequest, {
        items: [
          {
            id: validCropId1,
            version: 0,
            arrival: { arrivedAt: '2026-05-12' }
          }
        ]
      });

      expect(errors).toEqual({ 'items.0.arrival': 'Unknown field' });
    });

    it('refuses a transplant history on an item', async () => {
      const errors = await errorsOf(batchUpdatePlantInstancesRequest, {
        items: [{ id: validCropId1, version: 0, transplants: [] }]
      });

      expect(errors).toEqual({ 'items.0.transplants': 'Unknown field' });
    });
  });

  describe('transplantPlantInstancesRequest', () => {
    const item = (id = validCropId1): Record<string, unknown> => ({
      id,
      version: 0,
      bedId: validBedId,
      position: { x: 10, y: 20 }
    });
    const cropIds = (count: number): string[] =>
      Array.from(
        { length: count },
        (_unused, index) =>
          `${index.toString(16).padStart(8, '0')}-3333-4333-8333-333333333333`
      );

    const accepts = async (body: Record<string, unknown>): Promise<void> => {
      const req = buildRequest({ body });
      const { res } = buildResponse();

      await expect(
        runWithValidation(transplantPlantInstancesRequest, req, res)
      ).resolves.toBeUndefined();
    };

    it('accepts a day and items with and without a position', async () => {
      await accepts({
        transplantedAt: '2026-04-15',
        items: [item(), { id: validCropId2, version: 3, bedId: validBedId }]
      });
    });

    it('accepts as many items as the batch limit', async () => {
      await accepts({
        transplantedAt: '2026-04-15',
        items: cropIds(MAX_CROP_BATCH_ITEMS).map((id) => item(id))
      });
    });

    it('refuses a request without a day', async () => {
      const errors = await errorsOf(transplantPlantInstancesRequest, {
        items: [item()]
      });

      expect(errors).toHaveProperty(['transplantedAt']);
    });

    it.each(['2026-04-15T08:00:00Z', '15/04/2026', '2026-4-15'])(
      'refuses the day %s',
      async (transplantedAt) => {
        const errors = await errorsOf(transplantPlantInstancesRequest, {
          transplantedAt,
          items: [item()]
        });

        expect(errors).toHaveProperty(['transplantedAt']);
      }
    );

    it.each([
      ['no items', []],
      [
        'more items than the batch limit',
        cropIds(MAX_CROP_BATCH_ITEMS + 1).map((id) => item(id))
      ]
    ])('refuses %s', async (_label, items) => {
      const errors = await errorsOf(transplantPlantInstancesRequest, {
        transplantedAt: '2026-04-15',
        items
      });

      expect(errors).toHaveProperty('items');
    });

    it('refuses a crop sent twice', async () => {
      const errors = await errorsOf(transplantPlantInstancesRequest, {
        transplantedAt: '2026-04-15',
        items: [item(), item()]
      });

      expect(errors.items).toBe('Duplicate item IDs within batch');
    });

    it.each([
      ['a crop id that is not a uuid', { id: 'crop-1' }, 'items.0.id'],
      ['a bed id that is not a uuid', { bedId: 'bed-1' }, 'items.0.bedId'],
      ['a fractional version', { version: 1.5 }, 'items.0.version'],
      ['a negative version', { version: -1 }, 'items.0.version'],
      [
        'a negative coordinate',
        { position: { x: -1, y: 5 } },
        'items.0.position.x'
      ]
    ])('refuses %s', async (_label, change, field) => {
      const errors = await errorsOf(transplantPlantInstancesRequest, {
        transplantedAt: '2026-04-15',
        items: [{ ...item(), ...change }]
      });

      expect(errors).toHaveProperty([field]);
    });

    it.each([
      ['transplants', { transplants: [] }, 'items.0.transplants'],
      ['growthStatus', { growthStatus: 'planted' }, 'items.0.growthStatus'],
      [
        'an extra key in position',
        { position: { x: 1, y: 2, z: 3 } },
        'items.0.position.z'
      ]
    ])('refuses the unknown field %s', async (_label, change, field) => {
      const errors = await errorsOf(transplantPlantInstancesRequest, {
        transplantedAt: '2026-04-15',
        items: [{ ...item(), ...change }]
      });

      expect(errors).toEqual({ [field]: 'Unknown field' });
    });

    it('refuses an unknown field at the top of the body', async () => {
      const errors = await errorsOf(transplantPlantInstancesRequest, {
        transplantedAt: '2026-04-15',
        bedId: validBedId,
        items: [item()]
      });

      expect(errors).toEqual({ bedId: 'Unknown field' });
    });
  });

  describe('batchRemovePlantInstancesRequest', () => {
    it('accepts valid batch remove payload', async () => {
      const req = buildRequest({
        body: {
          items: [
            { id: validCropId1, version: 0, reason: 'mistake' },
            {
              id: validCropId2,
              version: 1,
              reason: 'harvested',
              endedAt: '2026-09-15'
            },
            {
              id: '1c2d3e4f-0000-4000-8000-000000000003',
              version: 0,
              reason: 'thinned',
              endedAt: '2026-09-15'
            }
          ]
        }
      });
      const { res } = buildResponse();

      const error = await runWithValidation(
        batchRemovePlantInstancesRequest,
        req,
        res
      );

      expect(error).toBeUndefined();
    });

    it('rejects empty items array', async () => {
      const errors = await errorsOf(batchRemovePlantInstancesRequest, {
        items: []
      });

      expect(errors).toHaveProperty('items');
    });

    it('rejects duplicate IDs within remove batch', async () => {
      const errors = await errorsOf(batchRemovePlantInstancesRequest, {
        items: [
          { id: validCropId1, version: 0, reason: 'dead' },
          { id: validCropId1, version: 0, reason: 'dead' }
        ]
      });

      expect(errors).toHaveProperty('items');
      expect(errors.items).toBe('Duplicate item IDs within batch');
    });

    it('requires the reason of each item', async () => {
      const errors = await errorsOf(batchRemovePlantInstancesRequest, {
        items: [
          { id: validCropId1, version: 0, reason: 'dead' },
          { id: validCropId2, version: 0 }
        ]
      });

      expect(Object.keys(errors)).toEqual(['items.1.reason']);
    });

    it.each(['eaten', 'handed_over'])(
      'refuses the reason %s',
      async (reason) => {
        const errors = await errorsOf(batchRemovePlantInstancesRequest, {
          items: [{ id: validCropId1, version: 0, reason }]
        });

        expect(Object.keys(errors)).toEqual(['items.0.reason']);
      }
    );

    it('refuses an end day on an item removed as not_germinated', async () => {
      const errors = await errorsOf(batchRemovePlantInstancesRequest, {
        items: [
          {
            id: validCropId1,
            version: 0,
            reason: 'not_germinated',
            endedAt: '2026-09-15'
          }
        ]
      });

      expect(Object.keys(errors)).toEqual(['items.0.endedAt']);
    });

    it('refuses an end day on an item removed by mistake', async () => {
      const errors = await errorsOf(batchRemovePlantInstancesRequest, {
        items: [
          { id: validCropId1, version: 0, reason: 'harvested' },
          {
            id: validCropId2,
            version: 0,
            reason: 'mistake',
            endedAt: '2026-09-15'
          }
        ]
      });

      expect(Object.keys(errors)).toEqual(['items.1.endedAt']);
    });

    it('refuses an end day that is not a calendar day', async () => {
      const errors = await errorsOf(batchRemovePlantInstancesRequest, {
        items: [
          {
            id: validCropId1,
            version: 0,
            reason: 'harvested',
            endedAt: '2026-02-30'
          }
        ]
      });

      expect(Object.keys(errors)).toEqual(['items.0.endedAt']);
    });

    it('refuses an unknown item field', async () => {
      const errors = await errorsOf(batchRemovePlantInstancesRequest, {
        items: [
          { id: validCropId1, version: 0, reason: 'dead', growthStatus: 'dead' }
        ]
      });

      expect(errors).toHaveProperty(['items.0.growthStatus'], 'Unknown field');
    });
  });

  describe.each([
    {
      operation: 'place',
      schemas: batchPlacePlantInstancesRequest,
      bodyWith: (ids: string[]): Record<string, unknown> => ({
        bedId: validBedId,
        items: ids.map((id) => ({ id, plantId: validPlantId, sownAt }))
      })
    },
    {
      operation: 'update',
      schemas: batchUpdatePlantInstancesRequest,
      bodyWith: (ids: string[]): Record<string, unknown> => ({
        items: ids.map((id) => ({ id, version: 0 }))
      })
    },
    {
      operation: 'remove',
      schemas: batchRemovePlantInstancesRequest,
      bodyWith: (ids: string[]): Record<string, unknown> => ({
        items: ids.map((id) => ({ id, version: 0, reason: 'harvested' }))
      })
    }
  ])('batch $operation size limit', ({ schemas, bodyWith }) => {
    const distinctIds = (count: number): string[] =>
      Array.from(
        { length: count },
        (_unused, index) =>
          `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`
      );

    it('accepts as many items as the batch limit', async () => {
      const { res } = buildResponse();

      await expect(
        runWithValidation(
          schemas,
          buildRequest({ body: bodyWith(distinctIds(MAX_CROP_BATCH_ITEMS)) }),
          res
        )
      ).resolves.toBeUndefined();
    });

    it('rejects more items than the batch limit', async () => {
      const errors = await errorsOf(
        schemas,
        bodyWith(distinctIds(MAX_CROP_BATCH_ITEMS + 1))
      );

      expect(errors).toHaveProperty('items');
    });
  });

  describe('seed source and germination in a batch', () => {
    const seedLotId = '55555555-5555-4555-8555-555555555555';
    const holeId = '66666666-6666-4666-8666-666666666666';

    it('accepts a seed lot and a hole on every sown item', async () => {
      const req = buildRequest({
        body: {
          bedId: validBedId,
          items: [
            {
              id: validCropId1,
              plantId: validPlantId,
              sownAt,
              seedLotId,
              holeId
            },
            { id: validCropId2, plantId: validPlantId, sownAt, holeId }
          ]
        }
      });
      const { res } = buildResponse();

      await expect(
        runWithValidation(batchPlacePlantInstancesRequest, req, res)
      ).resolves.toBeUndefined();
    });

    it.each([
      [
        'sown items',
        batchPlacePlantInstancesRequest,
        { bedId: validBedId },
        { plantId: validPlantId, sownAt }
      ],
      ['update items', batchUpdatePlantInstancesRequest, {}, { version: 0 }]
    ])(
      'takes the confirmation of the sowing as an optional boolean on %s',
      async (_case, request, top, item) => {
        const body = {
          ...top,
          items: [
            { id: validCropId1, ...item, sownHere: true },
            { id: validCropId2, ...item, sownHere: false }
          ]
        };
        const { res } = buildResponse();

        const validation = runWithValidation(
          request,
          buildRequest({ body }),
          res
        );

        await expect(validation).resolves.toBeUndefined();
      }
    );

    it.each([
      [
        'sown items',
        batchPlacePlantInstancesRequest,
        { bedId: validBedId },
        { plantId: validPlantId, sownAt }
      ],
      ['update items', batchUpdatePlantInstancesRequest, {}, { version: 0 }]
    ])(
      'rejects null as the confirmation of the sowing on %s',
      async (_case, request, top, item) => {
        const body = {
          ...top,
          items: [
            { id: validCropId1, ...item, sownHere: true },
            { id: validCropId2, ...item, sownHere: null }
          ]
        };

        const errors = await errorsOf(request, body);

        expect(Object.keys(errors)).toEqual(['items.1.sownHere']);
      }
    );

    it('accepts a corrected lot, a cleared lot and a germination day on update items', async () => {
      const req = buildRequest({
        body: {
          items: [
            { id: validCropId1, version: 0, seedLotId, germinatedAt: sownAt },
            {
              id: validCropId2,
              version: 0,
              seedLotId: null,
              germinatedAt: null
            }
          ]
        }
      });
      const { res } = buildResponse();

      await expect(
        runWithValidation(batchUpdatePlantInstancesRequest, req, res)
      ).resolves.toBeUndefined();
    });

    it('refuses a hole on an update item at that item', async () => {
      const errors = await errorsOf(batchUpdatePlantInstancesRequest, {
        items: [
          { id: validCropId1, version: 0 },
          { id: validCropId2, version: 0, holeId }
        ]
      });

      expect(errors).toEqual({
        'items.1.holeId': 'cannot be changed after sowing'
      });
    });
  });

  describe('handOverPlantInstancesRequest', () => {
    const handedOverAt = '2026-05-12';
    const item = (id = validCropId1): Record<string, unknown> => ({
      id,
      version: 0,
      bedId: validBedId
    });

    it('accepts a day and items with and without a position', async () => {
      const req = buildRequest({
        body: {
          handedOverAt,
          items: [{ ...item(), position: { x: 10, y: 20 } }, item(validCropId2)]
        }
      });
      const { res } = buildResponse();

      await expect(
        runWithValidation(handOverPlantInstancesRequest, req, res)
      ).resolves.toBeUndefined();
    });

    it.each([
      ['no day', { items: [item()] }, 'handedOverAt'],
      [
        'an instant as the day',
        { handedOverAt: '2026-05-12T08:00:00Z', items: [item()] },
        'handedOverAt'
      ],
      ['no items', { handedOverAt, items: [] }, 'items'],
      [
        'more items than the batch limit',
        {
          handedOverAt,
          items: Array.from({ length: MAX_CROP_BATCH_ITEMS + 1 }, (_u, index) =>
            item(
              `${index.toString(16).padStart(8, '0')}-3333-4333-8333-333333333333`
            )
          )
        },
        'items'
      ],
      ['a repeated crop', { handedOverAt, items: [item(), item()] }, 'items'],
      [
        'an unknown field',
        { handedOverAt, items: [item()], locationId: validBedId },
        'locationId'
      ],
      [
        'an unknown field in an item',
        { handedOverAt, items: [{ ...item(), notes: 'x' }] },
        'items.0.notes'
      ]
    ])('refuses %s', async (_label, body, field) => {
      const errors = await errorsOf(handOverPlantInstancesRequest, body);

      expect(errors).toHaveProperty([field]);
    });
  });
});
