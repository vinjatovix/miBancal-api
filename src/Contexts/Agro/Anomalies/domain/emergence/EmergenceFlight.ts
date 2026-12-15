import {
  emergenceThresholdsOf,
  type FlightThresholds
} from './emergenceThresholds.js';
import type { EmergenceFlightPrimitives } from './types/index.js';

export class EmergenceFlight {
  private constructor(private readonly thresholds: FlightThresholds) {}

  static fromPrimitives(
    primitives: EmergenceFlightPrimitives,
    index: number
  ): EmergenceFlight {
    return new EmergenceFlight(
      emergenceThresholdsOf(
        primitives.thresholds,
        `flights.${index}.thresholds`
      )
    );
  }

  get startDegreeDays(): number {
    return this.thresholds[0].degreeDays;
  }

  get hasEnd(): boolean {
    return this.thresholds.some(({ point }) => point === 'end');
  }

  toPrimitives(): EmergenceFlightPrimitives {
    return {
      thresholds: this.thresholds.map((threshold) => threshold.toPrimitives())
    };
  }
}
