import { InvalidArgumentException } from '../../../shared/domain/errors/index.js';
import type { SeedLotId } from '../../SeedLots/domain/SeedLotId.js';
import type { HoleId } from './HoleId.js';
import type { Arrival, BoughtSeedling } from './value-objects/index.js';

export type SeedSource = {
  seedLotId?: SeedLotId | undefined;
  holeId?: HoleId | undefined;
  sownHere?: true | undefined;
  boughtSeedling?: BoughtSeedling | undefined;
  arrival?: Arrival | undefined;
};

const NOT_ON_ARRIVED_CROP =
  'must be absent on a crop that arrived with a handover';

export const refuseSourceOfArrivedCrop = (field: keyof SeedSource): never => {
  throw new InvalidArgumentException(
    'A crop that arrived with a handover has no sowing source of its own',
    { [field]: NOT_ON_ARRIVED_CROP }
  );
};

const assertArrivedCropHasNoSource = (source: SeedSource): void => {
  const given = (
    ['sownHere', 'boughtSeedling', 'seedLotId', 'holeId'] as const
  ).find((field) => source[field] !== undefined);

  if (given !== undefined) refuseSourceOfArrivedCrop(given);
};

/**
 * A seed lot, a sowing hole and a confirmed sowing describe seeds the gardener
 * sowed; a bought seedling was sown by the nursery, so it carries none of them.
 * A crop that arrived was sown by its former owner, so it carries none either.
 */
export const assertSeedSourceFits = (source: SeedSource): void => {
  const { sownHere, seedLotId, holeId, boughtSeedling, arrival } = source;
  if (arrival !== undefined) assertArrivedCropHasNoSource(source);
  if (boughtSeedling === undefined) return;

  if (sownHere !== undefined) {
    throw new InvalidArgumentException(
      'A bought seedling was not sown in the garden',
      { sownHere: 'must not be confirmed with boughtSeedling' }
    );
  }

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
