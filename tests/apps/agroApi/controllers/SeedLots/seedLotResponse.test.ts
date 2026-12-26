import { seedLotResponseSchema } from '../../../../../src/apps/agroApi/controllers/SeedLots/responseSchemas.js';
import { toSeedLotResponse } from '../../../../../src/apps/agroApi/controllers/SeedLots/seedLotResponse.js';
import type { SeedLot } from '../../../../../src/Contexts/Agro/SeedLots/domain/entities/SeedLot.js';
import { SeedLotFactory } from '../../../../Contexts/Agro/SeedLots/domain/mothers/SeedLotFactory.js';
import { throughJson } from '../../../../shared/utils/throughJson.js';

const asJson = (seedLot: SeedLot): Record<string, unknown> =>
  throughJson(toSeedLotResponse(seedLot)) as Record<string, unknown>;

describe('toSeedLotResponse', () => {
  it('answers every field of a complete lot, matching its schema', () => {
    const seedLot = SeedLotFactory.full();

    const body = asJson(seedLot);

    expect(seedLotResponseSchema.safeParse(body).success).toBe(true);
    expect(body).toMatchObject({
      id: seedLot.id,
      plantId: seedLot.plantId,
      origin: 'purchased',
      purchasedAt: '2026-02-14',
      version: 0
    });
  });

  it('leaves unset optional fields out of the body', () => {
    const body = asJson(SeedLotFactory.create());

    for (const field of [
      'variety',
      'supplier',
      'purchasedAt',
      'harvestedAt',
      'expiresAt',
      'season',
      'notes'
    ]) {
      expect(body).not.toHaveProperty(field);
    }
    expect(Object.values(body)).not.toContain(null);
  });

  it('never leaks the owner or the deletion state', () => {
    const body = asJson(SeedLotFactory.deleted());

    expect(body).not.toHaveProperty('userId');
    expect(body).not.toHaveProperty('status');
    expect(body).not.toHaveProperty('deletedAt');
    expect(body).not.toHaveProperty('metadata');
  });
});
