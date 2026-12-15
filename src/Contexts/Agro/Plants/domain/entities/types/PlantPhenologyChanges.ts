import type { PartialRange } from '../../../../../../shared/domain/value-objects/interfaces/PartialRange.js';
import type { PlantThermalMilestonePrimitives } from './PlantThermalPrimitives.js';
import type { PollinationType } from './PollinationType.js';

// PATCH semantics: an absent field is kept, `null` removes an optional one.

export type PlantSowingChanges = {
  months?: number[];
  seedsPerHole?: PartialRange;
  germinationDays?: PartialRange;
  methods?: {
    direct?: { depthCm?: PartialRange };
    starter?: { depthCm?: PartialRange } | null;
  };
};

export type PlantFloweringChanges = {
  months?: number[];
  pollination?: {
    types?: PollinationType[];
    agents?: string[] | null;
  } | null;
};

export type PlantHarvestChanges = {
  months?: number[];
  description?: string | null;
};

// Lists replace the stored ones as a whole; an empty `sources` list removes it.
export type PlantThermalChanges = {
  baseTemperature?: number;
  upperCutoff?: number | null;
  milestones?: PlantThermalMilestonePrimitives[];
  sources?: string[] | null;
};

export type PlantPhenologyChanges = {
  // `null` clears the sowing block; an object merges (when sowing exists) or
  // builds a full one (when it is absent); an absent key keeps the stored value.
  sowing?: PlantSowingChanges | null;
  flowering?: PlantFloweringChanges;
  harvest?: PlantHarvestChanges;
  thermal?: PlantThermalChanges | null;
};
