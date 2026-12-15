import { patchField } from '../../../../../shared/domain/utils/patchField.js';
import { normaliseCitations } from '../../../shared/domain/citations/index.js';
import {
  checkBaseTemperature,
  checkUpperCutoff
} from '../../../shared/domain/degreeDays/index.js';
import type { PlantThermalChanges } from '../entities/types/PlantPhenologyChanges.js';
import type {
  PlantThermalMilestonePrimitives,
  PlantThermalPrimitives
} from '../entities/types/PlantThermalPrimitives.js';
import { ThermalMilestoneName } from '../entities/types/ThermalMilestoneName.js';
import { PlantThermalMilestone } from './PlantThermalMilestone.js';
import { rejectThermalField, thermalText } from './thermalRejection.js';

const MILESTONES_MAX = Object.keys(ThermalMilestoneName).length;

/**
 * The heat a species needs to develop, for a standard mid-season reference
 * cultivar. Every rule is checked on the resulting profile, so a PATCH that
 * raises the base above the stored cut-off is rejected.
 */
export class PlantThermal {
  readonly baseTemperature: number;
  readonly upperCutoff?: number;
  readonly milestones: PlantThermalMilestone[];
  readonly sources?: string[];

  constructor(primitives: PlantThermalPrimitives) {
    checkBaseTemperature(primitives.baseTemperature, rejectThermalField);
    this.baseTemperature = primitives.baseTemperature;
    if (primitives.upperCutoff !== undefined) {
      checkUpperCutoff(
        primitives.upperCutoff,
        primitives.baseTemperature,
        rejectThermalField
      );
      this.upperCutoff = primitives.upperCutoff;
    }
    this.milestones = PlantThermal.buildMilestones(primitives.milestones);
    const sources = normaliseCitations(
      primitives.sources ?? [],
      thermalText,
      rejectThermalField
    );
    if (sources.length > 0) this.sources = sources;
  }

  static fromChanges(changes: PlantThermalChanges): PlantThermal {
    const { baseTemperature, milestones } = changes;
    if (baseTemperature === undefined) {
      rejectThermalField('baseTemperature', 'is required for a new profile');
    }
    if (milestones === undefined) {
      rejectThermalField('milestones', 'is required for a new profile');
    }
    const upperCutoff = changes.upperCutoff ?? undefined;
    const sources = changes.sources ?? undefined;
    return new PlantThermal({
      baseTemperature,
      ...(upperCutoff !== undefined && { upperCutoff }),
      milestones,
      ...(sources !== undefined && { sources })
    });
  }

  update(changes: PlantThermalChanges): PlantThermal {
    const upperCutoff = patchField(changes.upperCutoff, this.upperCutoff);
    const sources = patchField(changes.sources, this.sources);
    return new PlantThermal({
      baseTemperature: changes.baseTemperature ?? this.baseTemperature,
      ...(upperCutoff !== undefined && { upperCutoff }),
      milestones: changes.milestones ?? this.milestonePrimitives(),
      ...(sources !== undefined && { sources })
    });
  }

  toPrimitives(): PlantThermalPrimitives {
    return {
      baseTemperature: this.baseTemperature,
      ...(this.upperCutoff !== undefined && { upperCutoff: this.upperCutoff }),
      milestones: this.milestonePrimitives(),
      ...(this.sources !== undefined && { sources: [...this.sources] })
    };
  }

  static fromPrimitives(primitives: PlantThermalPrimitives): PlantThermal {
    return new PlantThermal(primitives);
  }

  private milestonePrimitives(): PlantThermalMilestonePrimitives[] {
    return this.milestones.map((milestone) => milestone.toPrimitives());
  }

  private static buildMilestones(
    milestones: readonly PlantThermalMilestonePrimitives[]
  ): PlantThermalMilestone[] {
    if (milestones.length === 0 || milestones.length > MILESTONES_MAX) {
      rejectThermalField(
        'milestones',
        `must have between 1 and ${MILESTONES_MAX} milestones`
      );
    }
    const built = milestones.map((milestone, index) =>
      PlantThermalMilestone.fromPrimitives(milestone, index)
    );
    const names = new Set(built.map((milestone) => milestone.milestone));
    if (names.size !== built.length) {
      rejectThermalField('milestones', 'cannot repeat a milestone');
    }
    return built;
  }
}
