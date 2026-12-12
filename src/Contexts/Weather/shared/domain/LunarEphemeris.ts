import type { CoordinatesPrimitives } from '../../../shared/domain/spatial/index.js';

export type MoonData = {
  phase: number;
  moonrise?: string;
  moonset?: string;
};

export type MoonRiseSet = {
  moonrise?: string;
  moonset?: string;
};

export interface LunarEphemeris {
  phaseAt(date: string): number;
  riseSet(
    date: string,
    coordinates: CoordinatesPrimitives,
    timezone: string
  ): MoonRiseSet;
}

export const moonOn = (
  ephemeris: LunarEphemeris,
  date: string,
  coordinates: CoordinatesPrimitives,
  timezone: string | undefined
): MoonData => ({
  phase: ephemeris.phaseAt(date),
  ...(timezone !== undefined
    ? ephemeris.riseSet(date, coordinates, timezone)
    : {})
});
