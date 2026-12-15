import { InvalidArgumentException } from '../../../shared/domain/errors/index.js';
import type { SeedLotId } from '../../SeedLots/domain/SeedLotId.js';
import type { HoleId } from './HoleId.js';
import type { BoughtSeedling } from './value-objects/index.js';

export type SeedSource = {
  seedLotId?: SeedLotId | undefined;
  holeId?: HoleId | undefined;
  boughtSeedling?: BoughtSeedling | undefined;
};

/**
 * A seed lot and a sowing hole describe seeds the gardener sowed; a bought
 * seedling was sown by the nursery, so it carries neither.
 */
export const assertSeedSourceFitsSeedling = ({
  seedLotId,
  holeId,
  boughtSeedling
}: SeedSource): void => {
  if (boughtSeedling === undefined) return;

  if (seedLotId !== undefined) {
    throw new InvalidArgumentException(
      'A bought seedling cannot come from a seed lot',
      { seedLotId: 'must not be sent with boughtSeedling' }
    );
  }

  if (holeId !== undefined) {
    throw new InvalidArgumentException(
      'A bought seedling cannot share a sowing hole',
      { holeId: 'must not be sent with boughtSeedling' }
    );
  }
};
