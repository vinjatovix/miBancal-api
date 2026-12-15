import type { CoordinatesPrimitives } from '../../../shared/domain/spatial/index.js';
import {
  moonOn,
  type LunarEphemeris,
  type MoonData
} from './LunarEphemeris.js';
import type { WeatherVariableSelection } from './WeatherVariable.js';

export type MoonCalendar = ReadonlyMap<string, MoonData>;

export type MoonCalendarDay = {
  date: string;
  timezone?: string | undefined;
};

const EMPTY_MOON_CALENDAR: MoonCalendar = new Map<string, MoonData>();

export const moonCalendar = (
  ephemeris: LunarEphemeris,
  selection: WeatherVariableSelection,
  coordinates: CoordinatesPrimitives,
  days: ReadonlyArray<MoonCalendarDay>
): MoonCalendar =>
  selection.has('moon')
    ? new Map(
        days.map(({ date, timezone }) => [
          date,
          moonOn(ephemeris, date, coordinates, timezone)
        ])
      )
    : EMPTY_MOON_CALENDAR;
