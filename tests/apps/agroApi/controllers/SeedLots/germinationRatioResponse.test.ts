import { getSeedLotGerminationRatioRequest } from '../../../../../src/apps/agroApi/controllers/SeedLots/requestSchemas.js';
import { seedLotGerminationRatioResponseSchema } from '../../../../../src/apps/agroApi/controllers/SeedLots/responseSchemas.js';
import { HttpError } from '../../../../../src/shared/errors/index.js';
import {
  buildRequest,
  buildResponse,
  runWithValidation
} from '../../shared/fixtures/httpFakes.js';

const SEED_LOT_ID = '0b7f1c2e-5d4a-4c1b-9f3e-2a6d8e1f4b70';
const BED_ID = '9a1e4b2c-7d3f-4e5a-8b6c-1d2e3f4a5b6c';

const counts = { sown: 1, germinated: 0, notGerminated: 0, pending: 1 };

describe('germination ratio response', () => {
  it('accepts a ratio with no percentage, holes or seeds without a hole', () => {
    expect(
      seedLotGerminationRatioResponseSchema.safeParse({
        seedLotId: SEED_LOT_ID,
        ...counts,
        batches: [{ bedId: BED_ID, sownAt: '2026-03-01', ...counts }]
      }).success
    ).toBe(true);
  });

  it.each([
    ['a null percentage', { percentage: null }],
    ['an unknown key', { ratio: 1 }]
  ])('refuses %s', (_case, extra) => {
    expect(
      seedLotGerminationRatioResponseSchema.safeParse({
        seedLotId: SEED_LOT_ID,
        ...counts,
        ...extra,
        batches: []
      }).success
    ).toBe(false);
  });

  it('refuses seeds without a hole counted as zero', () => {
    expect(
      seedLotGerminationRatioResponseSchema.safeParse({
        seedLotId: SEED_LOT_ID,
        ...counts,
        batches: [
          {
            bedId: BED_ID,
            sownAt: '2026-03-01',
            ...counts,
            holes: [],
            withoutHole: { sown: 0, germinated: 0 }
          }
        ]
      }).success
    ).toBe(false);
  });
});

describe('germination ratio request', () => {
  it('refuses an unknown include value', async () => {
    const { res } = buildResponse();

    const error = await runWithValidation(
      getSeedLotGerminationRatioRequest,
      buildRequest({
        params: { id: SEED_LOT_ID },
        query: { include: 'seeds' }
      }),
      res
    );

    expect(error).toBeInstanceOf(HttpError);
    expect((error as HttpError).errors).toHaveProperty('include');
  });
});
