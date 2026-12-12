import { patchField } from '../../../../../shared/domain/utils/patchField.js';
import { normaliseCitations } from '../../../shared/domain/citations/index.js';
import {
  checkBaseTemperature,
  checkUpperCutoff
} from '../../../shared/domain/degreeDays/index.js';
import { EmergenceCountFrom } from './EmergenceCountFrom.js';
import type { EmergenceFlight } from './EmergenceFlight.js';
import { emergenceFlightsOf } from './emergenceFlights.js';
import { emergenceText, rejectEmergenceField } from './emergenceRejection.js';
import type {
  EmergenceFlightPrimitives,
  PestEmergenceChanges,
  PestEmergencePrimitives
} from './types/index.js';

const requiredForANewModel = (field: string): never =>
  rejectEmergenceField(field, 'is required for a new model');

const assertSeasonCloses = (flights: readonly EmergenceFlight[]): void => {
  const lastIndex = flights.length - 1;
  if (flights[lastIndex]?.hasEnd === false) {
    rejectEmergenceField(
      `flights.${lastIndex}.thresholds`,
      'must include an end: the last flight closes the season'
    );
  }
};

export class PestEmergence {
  private readonly baseTemperature: number;
  private readonly upperCutoff?: number;
  private readonly countFrom: EmergenceCountFrom;
  private readonly flights: EmergenceFlight[];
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
    this.flights = emergenceFlightsOf(primitives.flights);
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
    const flights = changes.flights ?? requiredForANewModel('flights');
    const upperCutoff = changes.upperCutoff ?? undefined;
    const sources = changes.sources ?? undefined;
    return new PestEmergence({
      baseTemperature,
      ...(upperCutoff !== undefined && { upperCutoff }),
      countFrom,
      flights,
      ...(sources !== undefined && { sources })
    }).closingTheSeason();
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
      flights: changes.flights ?? this.flightPrimitives(),
      ...(sources !== undefined && { sources })
    }).closingTheSeason();
  }

  toPrimitives(): PestEmergencePrimitives {
    return {
      baseTemperature: this.baseTemperature,
      ...(this.upperCutoff !== undefined && { upperCutoff: this.upperCutoff }),
      countFrom: this.countFrom.toPrimitives(),
      flights: this.flightPrimitives(),
      ...(this.sources !== undefined && { sources: [...this.sources] })
    };
  }

  private closingTheSeason(): this {
    assertSeasonCloses(this.flights);
    return this;
  }

  private flightPrimitives(): EmergenceFlightPrimitives[] {
    return this.flights.map((flight) => flight.toPrimitives());
  }
}
