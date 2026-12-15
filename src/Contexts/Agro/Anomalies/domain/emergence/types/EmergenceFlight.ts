export const EMERGENCE_FLIGHTS_MAX = 5;

export const EMERGENCE_FLIGHT_STATES = [
  'expected',
  'underway',
  'over'
] as const;

export type EmergenceFlightState = (typeof EMERGENCE_FLIGHT_STATES)[number];
