import type { PlantThermalMilestonePrimitives } from '../entities/types/PlantThermalPrimitives.js';
import { ThermalMilestoneName } from '../entities/types/ThermalMilestoneName.js';
import { ThermalOriginEvent } from '../entities/types/ThermalOriginEvent.js';
import { rejectThermalField, thermalText } from './thermalRejection.js';

const MILESTONE_NAMES: ReadonlySet<string> = new Set(
  Object.values(ThermalMilestoneName)
);

const ORIGIN_EVENTS: ReadonlySet<string> = new Set(
  Object.values(ThermalOriginEvent)
);

/**
 * A development stage reached once `targetGdd` degree-days have accumulated
 * since `fromEvent`. Targets are not compared across milestones: lettuce is
 * harvested before it flowers.
 */
export class PlantThermalMilestone {
  readonly milestone: ThermalMilestoneName;
  readonly targetGdd: number;
  readonly fromEvent: ThermalOriginEvent;
  readonly description?: string;
  readonly approximate: boolean;

  constructor(primitives: PlantThermalMilestonePrimitives, index: number) {
    const field = `milestones.${index}`;
    PlantThermalMilestone.checkName(primitives.milestone, field);
    PlantThermalMilestone.checkTarget(primitives.targetGdd, field);
    PlantThermalMilestone.checkOrigin(primitives.fromEvent, field);
    this.milestone = primitives.milestone;
    this.targetGdd = primitives.targetGdd;
    this.fromEvent = primitives.fromEvent;
    this.approximate = primitives.approximate === true;
    if (primitives.description !== undefined) {
      this.description = thermalText(
        primitives.description,
        `${field}.description`
      );
    }
  }

  static fromPrimitives(
    primitives: PlantThermalMilestonePrimitives,
    index: number
  ): PlantThermalMilestone {
    return new PlantThermalMilestone(primitives, index);
  }

  toPrimitives(): PlantThermalMilestonePrimitives {
    return {
      milestone: this.milestone,
      targetGdd: this.targetGdd,
      fromEvent: this.fromEvent,
      ...(this.description !== undefined && { description: this.description }),
      ...(this.approximate && { approximate: true })
    };
  }

  private static checkName(name: string, field: string): void {
    if (!MILESTONE_NAMES.has(name)) {
      rejectThermalField(`${field}.milestone`, 'is not a known milestone');
    }
  }

  private static checkTarget(targetGdd: number, field: string): void {
    if (!Number.isFinite(targetGdd) || targetGdd <= 0) {
      rejectThermalField(
        `${field}.targetGdd`,
        'must be a positive finite number'
      );
    }
  }

  private static checkOrigin(event: string, field: string): void {
    if (!ORIGIN_EVENTS.has(event)) {
      rejectThermalField(`${field}.fromEvent`, 'is not a known starting event');
    }
  }
}
