import { InvalidArgumentException } from '../../../../shared/domain/errors/index.js';
import type { PlantId } from '../../../Plants/domain/PlantId.js';
import type { SeedLotId } from '../../../SeedLots/domain/SeedLotId.js';
import type { LiveSeedLot, SeedLotLookup } from '../queries/index.js';

/** A crop that names a seed lot, and the request field to blame if it is wrong. */
export type SeedLotClaim = {
  readonly seedLotId: SeedLotId;
  readonly plantId: PlantId;
  readonly field: string;
};

const SEED_LOT_MISMATCH =
  'must be a live seed lot of the same plant and the same owner as the bed';

export const assertSeedLotsMatch = (
  claims: readonly SeedLotClaim[],
  lots: readonly LiveSeedLot[]
): void => {
  const plantOfLot = new Map<string, string>(
    lots.map((lot) => [lot.id, lot.plantId])
  );
  const mismatches = claims.filter(
    ({ seedLotId, plantId }) => plantOfLot.get(seedLotId) !== plantId
  );

  if (mismatches.length === 0) return;

  throw new InvalidArgumentException(
    'A crop must come from a live seed lot of its own plant',
    Object.fromEntries(
      mismatches.map(({ field }) => [field, SEED_LOT_MISMATCH])
    )
  );
};

/** One read for the whole request, and none when no crop names a lot. */
export const checkSeedLots = async (
  seedLotLookup: SeedLotLookup,
  claims: readonly SeedLotClaim[],
  ownerId: string
): Promise<void> => {
  if (claims.length === 0) return;

  const ids = [...new Set(claims.map(({ seedLotId }) => seedLotId))];
  assertSeedLotsMatch(
    claims,
    await seedLotLookup.findLiveOwnedByIds(ids, ownerId)
  );
};
