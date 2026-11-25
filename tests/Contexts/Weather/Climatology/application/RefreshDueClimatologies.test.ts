import { describe, expect, it } from '@jest/globals';

import { RefreshDueClimatologies } from '../../../../../src/Contexts/Weather/Climatology/application/RefreshDueClimatologies.js';
import {
  positionOf,
  type CellClimatology
} from '../../../../../src/Contexts/Weather/Climatology/domain/index.js';
import {
  ArchiveHorizon,
  type DailyWeatherRecord,
  type WeatherCell
} from '../../../../../src/Contexts/Weather/History/domain/index.js';
import {
  fakeLogger,
  type FakeLogger
} from '../../../shared/infrastructure/mailer/fakeLogger.js';
import { FakeClock } from '../../History/__mocks__/FakeClock.js';
import { InMemoryWeatherCellRepository } from '../../History/__mocks__/InMemoryWeatherCellRepository.js';
import { InMemoryWeatherHistoryRepository } from '../../History/__mocks__/InMemoryWeatherHistoryRepository.js';
import { DailyWeatherRecordMother } from '../../History/domain/DailyWeatherRecordMother.js';
import { WeatherCellMother } from '../../History/domain/WeatherCellMother.js';
import { InMemoryCellClimatologyRepository } from '../__mocks__/InMemoryCellClimatologyRepository.js';
import { CellClimatologyMother } from '../domain/CellClimatologyMother.js';

const DAY = 86_400_000;
const NOW = new Date('2026-11-25T08:00:00.000Z');
const HORIZON = ArchiveHorizon.at(NOW);
const CELL = 'ezjmgt';
const A_YEAR_LATER = new Date(NOW.getTime() + 365 * DAY);

type Setup = {
  cells: WeatherCell[];
  days?: DailyWeatherRecord[];
  tables?: CellClimatology[];
  clock?: FakeClock;
};

const buildRefresh = ({
  cells,
  days = [],
  tables = [],
  clock = new FakeClock(NOW)
}: Setup) => {
  const cellRepository = new InMemoryWeatherCellRepository(cells);
  const history = new InMemoryWeatherHistoryRepository(days);
  const climatologies = new InMemoryCellClimatologyRepository(tables);
  const logger = fakeLogger();
  const refresh = new RefreshDueClimatologies({
    weatherCellRepository: cellRepository,
    weatherHistoryRepository: history,
    cellClimatologyRepository: climatologies,
    clock: clock.now,
    logger
  });
  return { refresh, cellRepository, history, climatologies, logger, clock };
};

const fiveYearsOfDays = (
  horizon: ArchiveHorizon = HORIZON
): DailyWeatherRecord[] =>
  DailyWeatherRecordMother.between({
    cell: CELL,
    from: horizon.fiveYearStart,
    to: horizon.latestFinalized
  });

const tableComputedDaysAgo = (days: number): CellClimatology =>
  CellClimatologyMother.computed({
    cell: CELL,
    period: { from: '2020-11-21', to: '2025-11-20' },
    computedAt: new Date(NOW.getTime() - days * DAY)
  });

const infoMessages = (logger: FakeLogger): string[] =>
  logger.info.mock.calls.map(([message]) => message);

const warnMessages = (logger: FakeLogger): string[] =>
  logger.warn.mock.calls.map(([message]) => message);

describe('RefreshDueClimatologies', () => {
  describe('first computation', () => {
    it('computes the table of a cell with five complete years and no table', async () => {
      const { refresh, climatologies, logger } = buildRefresh({
        cells: [WeatherCellMother.withFiveYearHistory(HORIZON)],
        days: fiveYearsOfDays()
      });

      await refresh.execute();

      const table = climatologies.stored(CELL);
      expect(table?.period).toEqual({
        from: HORIZON.fiveYearStart,
        to: HORIZON.latestFinalized
      });
      expect(table?.computedAt).toEqual(NOW);
      expect(table?.days).toHaveLength(366);
      expect(infoMessages(logger)).toContain(
        `Weather climatology computed for cell ${CELL} over ${HORIZON.fiveYearStart}…${HORIZON.latestFinalized}`
      );
    });

    it('computes nothing for a cell whose five years are not complete yet', async () => {
      const { refresh, climatologies } = buildRefresh({
        cells: [WeatherCellMother.midExtension(HORIZON, '2024-01-01')],
        days: fiveYearsOfDays()
      });

      await refresh.execute();

      expect(climatologies.saved).toEqual([]);
    });

    it('warns and computes nothing when a calendar day has no samples', async () => {
      const missing = new Set(
        Array.from({ length: 15 }, (_, index) => 200 + index)
      );
      const { refresh, climatologies, logger } = buildRefresh({
        cells: [WeatherCellMother.withFiveYearHistory(HORIZON)],
        days: fiveYearsOfDays().filter(
          ({ date }) => !missing.has(positionOf(date))
        )
      });

      await refresh.execute();

      expect(climatologies.saved).toEqual([]);
      expect(warnMessages(logger)).toContain(
        `Weather climatology not computed for cell ${CELL}: a calendar day has no samples`
      );
    });
  });

  describe('yearly refresh', () => {
    it('leaves a table computed less than a year ago as it is', async () => {
      const recent = tableComputedDaysAgo(364);
      const { refresh, climatologies } = buildRefresh({
        cells: [WeatherCellMother.withFiveYearHistory(HORIZON)],
        days: fiveYearsOfDays(),
        tables: [recent]
      });

      await refresh.execute();

      expect(climatologies.saved).toEqual([]);
      expect(climatologies.stored(CELL)).toBe(recent);
    });

    it.each([365, 400])(
      'recomputes a table computed %i days ago over the current five years',
      async (age) => {
        const { refresh, climatologies } = buildRefresh({
          cells: [WeatherCellMother.withFiveYearHistory(HORIZON)],
          days: fiveYearsOfDays(),
          tables: [tableComputedDaysAgo(age)]
        });

        await refresh.execute();

        expect(climatologies.stored(CELL)?.period).toEqual({
          from: HORIZON.fiveYearStart,
          to: HORIZON.latestFinalized
        });
        expect(climatologies.stored(CELL)?.computedAt).toEqual(NOW);
      }
    );

    it('keeps a due table readable while the five years are incomplete', async () => {
      const old = tableComputedDaysAgo(400);
      const lagging = WeatherCellMother.withFiveYearHistory(
        ArchiveHorizon.at(new Date(NOW.getTime() - 3 * DAY))
      );
      const { refresh, climatologies } = buildRefresh({
        cells: [lagging],
        days: fiveYearsOfDays(),
        tables: [old]
      });

      await refresh.execute();

      expect(climatologies.saved).toEqual([]);
      expect(climatologies.stored(CELL)).toBe(old);
    });

    it('keeps a due table when the new window lacks a calendar day', async () => {
      const old = tableComputedDaysAgo(400);
      const withoutTwoWeeks = new Set(
        Array.from({ length: 15 }, (_, index) => 150 + index)
      );
      const { refresh, climatologies } = buildRefresh({
        cells: [WeatherCellMother.withFiveYearHistory(HORIZON)],
        days: fiveYearsOfDays().filter(
          ({ date }) => !withoutTwoWeeks.has(positionOf(date))
        ),
        tables: [old]
      });

      await refresh.execute();

      expect(climatologies.saved).toEqual([]);
      expect(climatologies.stored(CELL)).toBe(old);
    });

    it('moves the period one year forward after a year of new stored days', async () => {
      const clock = new FakeClock(NOW);
      const later = ArchiveHorizon.at(A_YEAR_LATER);
      const { refresh, cellRepository, history, climatologies } = buildRefresh({
        cells: [WeatherCellMother.withFiveYearHistory(HORIZON)],
        days: fiveYearsOfDays(),
        clock
      });
      await refresh.execute();

      await history.replaceDays(
        DailyWeatherRecordMother.between({
          cell: CELL,
          from: HORIZON.latestFinalized,
          to: later.latestFinalized
        })
      );
      await cellRepository.saveCoverage(
        WeatherCellMother.withFiveYearHistory(later)
      );
      clock.advance(365 * DAY);
      await refresh.execute();

      expect(climatologies.saved).toHaveLength(2);
      expect(climatologies.stored(CELL)?.period).toEqual({
        from: later.fiveYearStart,
        to: later.latestFinalized
      });
    });
  });
});
