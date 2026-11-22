import type { RangePrimitives } from '../../../../../../shared/domain/value-objects/interfaces/RangePrimitives.js';
import type { MetadataPrimitives } from '../../../../../shared/domain/MetadataPrimitives.js';
import type { IdentityPrimitives } from './IdentityPrimitives.js';
import type { PlantEcologicalTraits } from './PlantEcologicalTraits.js';
import type { PlantKnowledgePrimitives } from './PlantKnowledgePrimitives.js';
import type { PlantLifecycleValue } from './PlantLifecycleValue.js';
import type { PlantSowingPrimitives } from './PlantSowingPrimitives.js';
import type { PlantStatus } from './PlantStatus.js';
import type { PlantThermalPrimitives } from './PlantThermalPrimitives.js';
import type { PollinationType } from './PollinationType.js';

export type PlantPrimitives = {
  id: string;

  identity: IdentityPrimitives;

  traits: {
    lifecycle: PlantLifecycleValue;
    size: {
      height: RangePrimitives;
      spread: RangePrimitives;
    };
    spacingCm: RangePrimitives;
    ecological?: PlantEcologicalTraits;
  };

  phenology: {
    sowing?: PlantSowingPrimitives;
    flowering: {
      months: number[];
      pollination?: {
        types: PollinationType[];
        agents?: string[];
      };
    };
    harvest: {
      months: number[];
      description?: string;
    };
    thermal?: PlantThermalPrimitives;
  };

  knowledge?: PlantKnowledgePrimitives;

  /** Slugs of catalog anomalies this plant is susceptible to (deduplicated). */
  anomalies?: string[];

  metadata: MetadataPrimitives;
  status: PlantStatus;
  deletedAt?: string | null;
  version: number;
};
