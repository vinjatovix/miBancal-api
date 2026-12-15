import { createHash } from 'node:crypto';

import type { PlantInstanceOutline } from '../../../PlantInstances/domain/repositories/interfaces/PlantInstanceRepository.js';

// 48 bits: always a safe integer, so the digest fits a version tag counter.
const DIGEST_HEX_DIGITS = 12;

type Versioned = { readonly id: string; readonly version: number };

const bedLine = (bed: Versioned): string => `b:${bed.id}:${bed.version}`;

const cropLine = (crop: PlantInstanceOutline): string =>
  `c:${crop.id}:${crop.bedId}:${crop.version}:${crop.seedLotId ?? ''}:${crop.holeId ?? ''}`;

const greenhouseLine = (greenhouse: Versioned): string =>
  `g:${greenhouse.id}:${greenhouse.version}`;

const byId = (a: Versioned, b: Versioned): number => a.id.localeCompare(b.id);

export const layoutDigest = (
  beds: readonly Versioned[],
  crops: readonly PlantInstanceOutline[],
  greenhouses: readonly Versioned[]
): number => {
  if (beds.length === 0 && greenhouses.length === 0) return 0;

  const lines = [
    ...beds.toSorted(byId).map(bedLine),
    ...crops.map(cropLine),
    ...greenhouses.toSorted(byId).map(greenhouseLine)
  ];
  const hex = createHash('sha256')
    .update(lines.join('\n'))
    .digest('hex')
    .slice(0, DIGEST_HEX_DIGITS);

  return Number.parseInt(hex, 16);
};
