import { describe, expect, it } from '@jest/globals';

import { AstronomyEngineLunarEphemeris } from '../../../../../src/Contexts/Weather/shared/infrastructure/AstronomyEngineLunarEphemeris.js';

const MADRID = { latitude: 40.4168, longitude: -3.7038 };
const SVALBARD = { latitude: 78.22, longitude: 15.65 };
const NEW_YORK = { latitude: 40.7128, longitude: -74.006 };
const BEIRUT = { latitude: 33.8938, longitude: 35.5018 };
const LOCAL_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

const ephemeris = new AstronomyEngineLunarEphemeris();

const daysFrom = (start: string, count: number): string[] =>
  Array.from({ length: count }, (_, index) =>
    new Date(Date.parse(`${start}T00:00:00.000Z`) + index * 86_400_000)
      .toISOString()
      .slice(0, 10)
  );

const decimalsOf = (value: number): number =>
  value.toString().split('.')[1]?.length ?? 0;

describe('AstronomyEngineLunarEphemeris', () => {
  describe('phaseAt', () => {
    it('is close to a full cycle boundary on a published new-moon date', () => {
      const phase = ephemeris.phaseAt('2026-01-18');

      expect(Math.min(phase, 1 - phase)).toBeLessThan(0.02);
    });

    it('is close to one half on a published full-moon date', () => {
      expect(ephemeris.phaseAt('2026-01-03')).toBeCloseTo(0.5, 1);
    });

    it('stays within [0, 1) with at most four decimals', () => {
      for (const date of daysFrom('2026-01-01', 60)) {
        const phase = ephemeris.phaseAt(date);

        expect(phase).toBeGreaterThanOrEqual(0);
        expect(phase).toBeLessThan(1);
        expect(decimalsOf(phase)).toBeLessThanOrEqual(4);
      }
    });

    it('increases monotonically from one new moon to the next', () => {
      const phases = daysFrom('2026-01-19', 28).map((date) =>
        ephemeris.phaseAt(date)
      );

      phases.slice(1).forEach((phase, index) => {
        expect(phase).toBeGreaterThan(phases[index] ?? 1);
      });
      expect(phases[0]).toBeLessThan(0.5);
      expect(phases.at(-1)).toBeGreaterThanOrEqual(0.5);
    });
  });

  describe('riseSet', () => {
    it('returns local wall-clock times in the site timezone', () => {
      expect(ephemeris.riseSet('2026-11-21', MADRID, 'Europe/Madrid')).toEqual({
        moonrise: '2026-11-21T15:37',
        moonset: '2026-11-21T04:19'
      });
    });

    it.each([
      ['Europe/Madrid', MADRID],
      ['America/New_York', NEW_YORK],
      ['Asia/Beirut', BEIRUT]
    ])(
      'reports only events on the requested local day across a year in %s',
      (timezone, coordinates) => {
        const misplaced = daysFrom('2026-01-01', 365).flatMap((date) =>
          Object.values(ephemeris.riseSet(date, coordinates, timezone)).filter(
            (time) => !time.startsWith(date)
          )
        );

        expect(misplaced).toEqual([]);
      }
    );

    it('omits moonrise on a local day when the moon does not rise', () => {
      const times = ephemeris.riseSet('2026-01-08', MADRID, 'Europe/Madrid');

      expect(times).not.toHaveProperty('moonrise');
      expect(times.moonset).toMatch(LOCAL_DATE_TIME);
    });

    it('omits both events when the moon neither rises nor sets that day', () => {
      expect(
        ephemeris.riseSet('2026-06-01', SVALBARD, 'Arctic/Longyearbyen')
      ).toEqual({});
    });

    it('omits the events for an unknown timezone', () => {
      expect(ephemeris.riseSet('2026-11-21', MADRID, 'Mars/Olympus')).toEqual(
        {}
      );
    });
  });
});
