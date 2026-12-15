import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import type * as AstronomyEngine from 'astronomy-engine';

import type { CoordinatesPrimitives } from '../../../shared/domain/spatial/index.js';
import type { LunarEphemeris, MoonRiseSet } from '../domain/index.js';

const MS_PER_DAY = 86_400_000;
const PHASE_PRECISION = 10_000;
const FULL_CIRCLE_DEGREES = 360;
// The package ships its ESM build as a plain `.js` file without
// `"type": "module"`, which the ts-node ESM loader used by the acceptance
// suite cannot load; its CommonJS build loads the same way everywhere.
const { Body, MoonPhase, Observer, SearchRiseSet } = createRequire(
  resolve(process.cwd(), 'package.json')
)('astronomy-engine') as typeof AstronomyEngine;
const RISE = 1;
const SET = -1;

type WallClock = {
  year: string;
  month: string;
  day: string;
  hour: string;
  minute: string;
  second: string;
};

const formatters = new Map<string, Intl.DateTimeFormat>();

const formatterFor = (timezone: string): Intl.DateTimeFormat => {
  const cached = formatters.get(timezone);
  if (cached !== undefined) {
    return cached;
  }
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
  formatters.set(timezone, formatter);
  return formatter;
};

const wallClockAt = (instant: number, timezone: string): WallClock => {
  const parts = formatterFor(timezone).formatToParts(new Date(instant));
  const valueOf = (type: keyof WallClock): string =>
    parts.find((part) => part.type === type)?.value ?? '00';
  return {
    year: valueOf('year'),
    month: valueOf('month'),
    day: valueOf('day'),
    hour: valueOf('hour'),
    minute: valueOf('minute'),
    second: valueOf('second')
  };
};

const offsetAt = (instant: number, timezone: string): number => {
  const clock = wallClockAt(instant, timezone);
  const wallClockAsUtc = Date.UTC(
    Number(clock.year),
    Number(clock.month) - 1,
    Number(clock.day),
    Number(clock.hour),
    Number(clock.minute),
    Number(clock.second)
  );
  return wallClockAsUtc - instant;
};

const civilMidnightUtc = (date: string): number =>
  Date.parse(`${date}T00:00:00.000Z`);

// Two passes so a midnight right after a daylight-saving change uses the
// offset in force at that midnight, not the one of the UTC guess.
const localMidnight = (date: string, timezone: string): number => {
  const guess = civilMidnightUtc(date);
  const firstPass = guess - offsetAt(guess, timezone);
  return guess - offsetAt(firstPass, timezone);
};

const nextCivilDay = (date: string): string =>
  new Date(civilMidnightUtc(date) + MS_PER_DAY).toISOString().slice(0, 10);

const localDateTime = (instant: number, timezone: string): string => {
  const { year, month, day, hour, minute } = wallClockAt(instant, timezone);
  return `${year}-${month}-${day}T${hour}:${minute}`;
};

const isKnownTimezone = (timezone: string): boolean => {
  try {
    formatterFor(timezone);
    return true;
  } catch {
    return false;
  }
};

export class AstronomyEngineLunarEphemeris implements LunarEphemeris {
  phaseAt(date: string): number {
    const degrees = MoonPhase(new Date(`${date}T12:00:00.000Z`));
    const phase =
      Math.round((degrees / FULL_CIRCLE_DEGREES) * PHASE_PRECISION) /
      PHASE_PRECISION;
    return phase >= 1 ? 0 : phase;
  }

  riseSet(
    date: string,
    { latitude, longitude }: CoordinatesPrimitives,
    timezone: string
  ): MoonRiseSet {
    if (!isKnownTimezone(timezone)) {
      return {};
    }
    const observer = new Observer(latitude, longitude, 0);
    const start = localMidnight(date, timezone);
    const end = localMidnight(nextCivilDay(date), timezone);
    const limitDays = (end - start) / MS_PER_DAY;

    const eventTime = (direction: number): string | undefined => {
      const found = SearchRiseSet(
        Body.Moon,
        observer,
        direction,
        new Date(start),
        limitDays
      );
      const instant = found?.date.getTime();
      return instant !== undefined && instant < end
        ? localDateTime(instant, timezone)
        : undefined;
    };

    const moonrise = eventTime(RISE);
    const moonset = eventTime(SET);

    return {
      ...(moonrise !== undefined ? { moonrise } : {}),
      ...(moonset !== undefined ? { moonset } : {})
    };
  }
}
