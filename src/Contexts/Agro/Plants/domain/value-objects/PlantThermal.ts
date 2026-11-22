import { patchField } from '../../../../../shared/domain/utils/patchField.js';
import type { PlantThermalChanges } from '../entities/types/PlantPhenologyChanges.js';
import type {
  PlantThermalMilestonePrimitives,
  PlantThermalPrimitives
} from '../entities/types/PlantThermalPrimitives.js';
import { ThermalMilestoneName } from '../entities/types/ThermalMilestoneName.js';
import { PlantThermalMilestone } from './PlantThermalMilestone.js';
import { rejectThermalField, thermalText } from './thermalRejection.js';

const BASE_TEMPERATURE_MIN = -5;
const BASE_TEMPERATURE_MAX = 35;
const UPPER_CUTOFF_MAX = 50;
const MILESTONES_MAX = Object.keys(ThermalMilestoneName).length;
const SOURCES_MAX = 200;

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
    PlantThermal.checkBaseTemperature(primitives.baseTemperature);
    this.baseTemperature = primitives.baseTemperature;
    if (primitives.upperCutoff !== undefined) {
      PlantThermal.checkUpperCutoff(
        primitives.upperCutoff,
        primitives.baseTemperature
      );
      this.upperCutoff = primitives.upperCutoff;
    }
    this.milestones = PlantThermal.buildMilestones(primitives.milestones);
    const sources = PlantThermal.buildSources(primitives.sources ?? []);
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

  private static checkBaseTemperature(value: number): void {
    if (
      !Number.isFinite(value) ||
      value < BASE_TEMPERATURE_MIN ||
      value > BASE_TEMPERATURE_MAX
    ) {
      rejectThermalField(
        'baseTemperature',
        `must be between ${BASE_TEMPERATURE_MIN} and ${BASE_TEMPERATURE_MAX} °C`
      );
    }
  }

  private static checkUpperCutoff(value: number, base: number): void {
    if (!Number.isFinite(value) || value > UPPER_CUTOFF_MAX) {
      rejectThermalField(
        'upperCutoff',
        `must be a number not above ${UPPER_CUTOFF_MAX} °C`
      );
    }
    if (value <= base) {
      rejectThermalField(
        'upperCutoff',
        'must be greater than the base temperature'
      );
    }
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

  private static buildSources(sources: readonly string[]): string[] {
    if (sources.length > SOURCES_MAX) {
      rejectThermalField('sources', `cannot exceed ${SOURCES_MAX} citations`);
    }
    const trimmed = sources.map((source, index) =>
      thermalText(source, `sources.${index}`)
    );
    const keys = new Set(trimmed.map((source) => source.toLowerCase()));
    if (keys.size !== trimmed.length) {
      rejectThermalField('sources', 'cannot repeat a citation');
    }
    return trimmed;
  }
}
