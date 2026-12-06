import { EmergenceFlight } from './EmergenceFlight.js';
import { rejectEmergenceField } from './emergenceRejection.js';
import {
  EMERGENCE_FLIGHTS_MAX,
  type EmergenceFlightPrimitives
} from './types/index.js';

const checkCount = (primitives: readonly EmergenceFlightPrimitives[]): void => {
  if (primitives.length === 0 || primitives.length > EMERGENCE_FLIGHTS_MAX) {
    rejectEmergenceField(
      'flights',
      `must have between 1 and ${EMERGENCE_FLIGHTS_MAX} flights`
    );
  }
};

const checkStartsInSeasonOrder = (
  flights: readonly EmergenceFlight[]
): void => {
  flights.forEach((flight, index) => {
    const previous = flights[index - 1];
    if (
      previous !== undefined &&
      flight.startDegreeDays <= previous.startDegreeDays
    ) {
      rejectEmergenceField(
        `flights.${index}.thresholds.0.degreeDays`,
        "must be greater than the previous flight's start"
      );
    }
  });
};

export const emergenceFlightsOf = (
  primitives: readonly EmergenceFlightPrimitives[]
): EmergenceFlight[] => {
  checkCount(primitives);
  const flights = primitives.map((flight, index) =>
    EmergenceFlight.fromPrimitives(flight, index)
  );
  checkStartsInSeasonOrder(flights);
  return flights;
};
