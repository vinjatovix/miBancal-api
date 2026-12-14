import { createHash } from 'node:crypto';

import type { PlantInstanceOutline } from '../../../PlantInstances/domain/repositories/interfaces/PlantInstanceRepository.js';

// 48 bits: always a safe integer, so the digest fits a version tag counter.
const DIGEST_HEX_DIGITS = 12;

type VersionedBed = { readonly id: string; readonly version: number };

const bedLine = (bed: VersionedBed): string => `b:${bed.id}:${bed.version}`;

const cropLine = (crop: PlantInstanceOutline): string =>
  `c:${crop.id}:${crop.bedId}:${crop.version}:${crop.seedLotId ?? ''}:${crop.holeId ?? ''}`;

const byId = (a: VersionedBed, b: VersionedBed): number =>
  a.id.localeCompare(b.id);

export const layoutDigest = (
  beds: readonly VersionedBed[],
  crops: readonly PlantInstanceOutline[]
): number => {
  if (beds.length === 0) return 0;

  const lines = [...[...beds].sort(byId).map(bedLine), ...crops.map(cropLine)];
  const hex = createHash('sha256')
    .update(lines.join('\n'))
    .digest('hex')
    .slice(0, DIGEST_HEX_DIGITS);

  return Number.parseInt(hex, 16);
};
