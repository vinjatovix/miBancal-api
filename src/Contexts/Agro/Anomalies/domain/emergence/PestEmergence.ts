import { patchField } from '../../../../../shared/domain/utils/patchField.js';
import { normaliseCitations } from '../../../shared/domain/citations/index.js';
import {
  checkBaseTemperature,
  checkUpperCutoff
} from '../../../shared/domain/degreeDays/index.js';
import { EmergenceCountFrom } from './EmergenceCountFrom.js';
import { emergenceText, rejectEmergenceField } from './emergenceRejection.js';
import type { EmergenceThreshold } from './EmergenceThreshold.js';
import { emergenceThresholdsOf } from './emergenceThresholds.js';
import type {
  EmergenceThresholdPrimitives,
  PestEmergenceChanges,
  PestEmergencePrimitives
} from './types/index.js';

const requiredForANewModel = (field: string): never =>
  rejectEmergenceField(field, 'is required for a new model');

export class PestEmergence {
  private readonly baseTemperature: number;
  private readonly upperCutoff?: number;
  private readonly countFrom: EmergenceCountFrom;
  private readonly thresholds: EmergenceThreshold[];
  private readonly sources?: string[];

  private constructor(primitives: PestEmergencePrimitives) {
    const { baseTemperature, upperCutoff } = primitives;
    checkBaseTemperature(baseTemperature, rejectEmergenceField);
    this.baseTemperature = baseTemperature;
    if (upperCutoff !== undefined) {
      checkUpperCutoff(upperCutoff, baseTemperature, rejectEmergenceField);
      this.upperCutoff = upperCutoff;
    }
    this.countFrom = EmergenceCountFrom.fromPrimitives(primitives.countFrom);
    this.thresholds = emergenceThresholdsOf(primitives.thresholds);
    const sources = normaliseCitations(
      primitives.sources ?? [],
      emergenceText,
      rejectEmergenceField
    );
    if (sources.length > 0) this.sources = sources;
  }

  static fromChanges(changes: PestEmergenceChanges): PestEmergence {
    const baseTemperature =
      changes.baseTemperature ?? requiredForANewModel('baseTemperature');
    const countFrom = changes.countFrom ?? requiredForANewModel('countFrom');
    const thresholds = changes.thresholds ?? requiredForANewModel('thresholds');
    const upperCutoff = changes.upperCutoff ?? undefined;
    const sources = changes.sources ?? undefined;
    return new PestEmergence({
      baseTemperature,
      ...(upperCutoff !== undefined && { upperCutoff }),
      countFrom,
      thresholds,
      ...(sources !== undefined && { sources })
    });
  }

  static fromPrimitives(primitives: PestEmergencePrimitives): PestEmergence {
    return new PestEmergence(primitives);
  }

  update(changes: PestEmergenceChanges): PestEmergence {
    const upperCutoff = patchField(changes.upperCutoff, this.upperCutoff);
    const sources = patchField(changes.sources, this.sources);
    return new PestEmergence({
      baseTemperature: changes.baseTemperature ?? this.baseTemperature,
      ...(upperCutoff !== undefined && { upperCutoff }),
      countFrom: changes.countFrom ?? this.countFrom.toPrimitives(),
      thresholds: changes.thresholds ?? this.thresholdPrimitives(),
      ...(sources !== undefined && { sources })
    });
  }

  toPrimitives(): PestEmergencePrimitives {
    return {
      baseTemperature: this.baseTemperature,
      ...(this.upperCutoff !== undefined && { upperCutoff: this.upperCutoff }),
      countFrom: this.countFrom.toPrimitives(),
      thresholds: this.thresholdPrimitives(),
      ...(this.sources !== undefined && { sources: [...this.sources] })
    };
  }

  private thresholdPrimitives(): EmergenceThresholdPrimitives[] {
    return this.thresholds.map((threshold) => threshold.toPrimitives());
  }
}
