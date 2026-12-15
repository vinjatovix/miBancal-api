import { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';
import {
  createSeedLotId,
  type SeedLotId
} from '../../../SeedLots/domain/SeedLotId.js';
import type { PlantInstance } from '../../domain/entities/PlantInstance.js';
import type { PlantInstanceDetailChanges } from '../../domain/entities/types/index.js';
import { createHoleId, type HoleId } from '../../domain/HoleId.js';
import type { SeedLotClaim } from './assertSeedLotsMatch.js';

export type SeedSourceInput = {
  seedLotId?: string | undefined;
  holeId?: string | undefined;
};

export type ParsedSeedSource = {
  seedLotId?: SeedLotId;
  holeId?: HoleId;
};

/** The lot and hole a seed is sown with; both stay out when not sent. */
export const parseSeedSource = ({
  seedLotId,
  holeId
}: SeedSourceInput): ParsedSeedSource => ({
  ...(seedLotId !== undefined && { seedLotId: createSeedLotId(seedLotId) }),
  ...(holeId !== undefined && { holeId: createHoleId(holeId) })
});

export type SeedingChangesInput = {
  seedLotId?: string | null | undefined;
  germinatedAt?: string | null | undefined;
};

type SeedingChanges = Pick<
  PlantInstanceDetailChanges,
  'seedLotId' | 'germinatedAt'
>;

const parseSeedLotChange = (
  seedLotId: string | null | undefined
): SeedLotId | null | undefined =>
  typeof seedLotId === 'string' ? createSeedLotId(seedLotId) : seedLotId;

const parseGerminationChange = (
  germinatedAt: string | null | undefined,
  field: string
): CalendarDate | null | undefined =>
  typeof germinatedAt === 'string'
    ? CalendarDate.parse(germinatedAt, field)
    : germinatedAt;

export const parseSeedingChanges = (
  { seedLotId, germinatedAt }: SeedingChangesInput,
  prefix: string
): SeedingChanges => ({
  seedLotId: parseSeedLotChange(seedLotId),
  germinatedAt: parseGerminationChange(germinatedAt, `${prefix}germinatedAt`)
});

/**
 * Only a lot that the request moves the crop to is checked: resending the
 * crop's current lot, even one deleted since, changes nothing.
 */
export const newSeedLotClaim = (
  crop: PlantInstance,
  seedLotId: SeedLotId | null | undefined,
  field: string
): SeedLotClaim[] =>
  typeof seedLotId === 'string' && seedLotId !== crop.seedLotId
    ? [{ seedLotId, plantId: crop.plantId, field }]
    : [];
