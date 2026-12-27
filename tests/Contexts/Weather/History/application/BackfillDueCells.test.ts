import { describe, expect, it } from '@jest/globals';

import { ArchiveSpendingGate } from '../../../../../src/Contexts/Weather/History/application/ArchiveSpendingGate.js';
import { BackfillDueCells } from '../../../../../src/Contexts/Weather/History/application/BackfillDueCells.js';
import {
  ARCHIVE_WORK_PRIORITY,
  ArchiveHorizon,
  WEATHER_MEASUREMENT_SET,
  WeatherCell,
  type ArchiveBudgetLimits,
  type ArchiveSpendingEntry,
  type DailyWeatherRecord
} from '../../../../../src/Contexts/Weather/History/domain/index.js';
import {
  addCivilDays,
  civilDaysInclusive,
  WeatherProviderRateLimitedError,
  WeatherProviderUnavailableError
} from '../../../../../src/Contexts/Weather/shared/domain/index.js';
import {
  fakeLogger,
  type FakeLogger
} from '../../../shared/infrastructure/mailer/fakeLogger.js';
import { FakeClock } from '../__mocks__/FakeClock.js';
import { InMemoryArchiveSpendingRepository } from '../__mocks__/InMemoryArchiveSpendingRepository.js';
import { InMemoryWeatherCellRepository } from '../__mocks__/InMemoryWeatherCellRepository.js';
import { InMemoryWeatherHistoryRepository } from '../__mocks__/InMemoryWeatherHistoryRepository.js';
import { RecordingWeatherArchiveProvider } from '../__mocks__/RecordingWeatherArchiveProvider.js';
import { DailyWeatherRecordMother } from '../domain/DailyWeatherRecordMother.js';
import { WeatherCellMother } from '../domain/WeatherCellMother.js';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const NOW = new Date('2026-11-25T08:00:00.000Z');
const HORIZON = ArchiveHorizon.at(NOW);
const L = HORIZON.latestFinalized;
const THREE_DAYS_EARLIER = ArchiveHorizon.at(new Date(NOW.getTime() - 3 * DAY));
const DEFAULT_LIMITS: ArchiveBudgetLimits = {
  perMinute: 300,
  perHour: 2_500,
  perDay: 5_000
};

const day = (offset: number): string => addCivilDays(L, offset);

const requestedAt = (minutes: number): Date =>
  new Date(Date.UTC(2026, 9, 1) + minutes * MINUTE);

type RunSetup = {
  cells: InMemoryWeatherCellRepository;
  limits?: ArchiveBudgetLimits;
  chunkDays?: number;
  clock?: FakeClock;
  ledger?: InMemoryArchiveSpendingRepository;
  history?: InMemoryWeatherHistoryRepository;
  provider?: RecordingWeatherArchiveProvider;
};

const buildRun = ({
  cells,
  limits = DEFAULT_LIMITS,
  chunkDays = 90,
  clock = new FakeClock(NOW),
  ledger = new InMemoryArchiveSpendingRepository(),
  history = new InMemoryWeatherHistoryRepository(),
  provider = new RecordingWeatherArchiveProvider()
}: RunSetup) => {
  const logger = fakeLogger();
  const backfill = new BackfillDueCells({
    weatherArchiveProvider: provider,
    weatherHistoryRepository: history,
    weatherCellRepository: cells,
    archiveSpendingGate: new ArchiveSpendingGate({
      archiveSpendingRepository: ledger,
      clock: clock.now,
      sleep: clock.sleep,
      archiveBudgetLimits: limits
    }),
    archiveChunkDays: chunkDays,
    clock: clock.now,
    logger
  });
  return { backfill, provider, history, cells, ledger, logger, clock };
};

const cellsOf = (...cells: WeatherCell[]): InMemoryWeatherCellRepository =>
  new InMemoryWeatherCellRepository(cells);

const worksOf = (ledger: InMemoryArchiveSpendingRepository): string[] =>
  ledger.entries().map(({ work }) => work);

const worksByPriority: readonly string[] = ARCHIVE_WORK_PRIORITY;

const priorityOf = (work: string): number => worksByPriority.indexOf(work);

const distinctInOrder = (values: string[]): string[] =>
  values.filter((value, index) => value !== values[index - 1]);

const cellsServedFor = (
  ledger: InMemoryArchiveSpendingRepository,
  work: string
): string[] =>
  distinctInOrder(
    ledger
      .entries()
      .filter((entry) => entry.work === work)
      .map(({ cell }) => cell)
  );

const infoMessages = (logger: FakeLogger): string[] =>
  logger.info.mock.calls.map(([message]) => message);

const warnMessages = (logger: FakeLogger): string[] =>
  logger.warn.mock.calls.map(([message]) => message);

const loggedFields = (
  calls: unknown[][],
  message: string
): Record<string, unknown> | undefined =>
  calls.find(([logged]) => logged === message)?.at(-1) as
    Record<string, unknown> | undefined;

const RUN_ENDED = 'Weather backfill run ended';
const NEW_DAYS_PENDING =
  'Weather backfill run ended with new days still pending';

const datesRequested = (provider: RecordingWeatherArchiveProvider): string[] =>
  provider.requests.flatMap(({ from, to }) =>
    Array.from({ length: civilDaysInclusive(from, to) }, (_, index) =>
      addCivilDays(from, index)
    )
  );

const spentEarlier = (cost: number): ArchiveSpendingEntry => ({
  at: new Date(NOW.getTime() - 2 * HOUR),
  cost,
  cell: 'ezjmgz',
  work: 'newDays'
});

describe('BackfillDueCells', () => {
  describe('order of the work', () => {
    it('serves new days, then first years, then re-captures, then extensions', async () => {
      const { backfill, ledger } = buildRun({
        cells: cellsOf(
          WeatherCellMother.registered({
            cell: 'first',
            firstRequestedAt: requestedAt(1)
          }),
          WeatherCellMother.withLegacyMeasurementSet(HORIZON, {
            cell: 'recapture',
            firstRequestedAt: requestedAt(2)
          }),
          WeatherCellMother.withFiveYearHistory(THREE_DAYS_EARLIER, {
            cell: 'behind',
            firstRequestedAt: requestedAt(3)
          })
        ),
        limits: { perMinute: 100, perHour: 200, perDay: 400 }
      });

      await backfill.execute();

      const works = worksOf(ledger);
      expect(distinctInOrder(works)).toEqual([
        'newDays',
        'firstYear',
        'recapture',
        'extension'
      ]);
      expect(works.map(priorityOf)).toEqual(
        [...works.map(priorityOf)].sort((a, b) => a - b)
      );
      expect(cellsServedFor(ledger, 'extension')).toEqual(['first']);
    });

    it('serves cells within a kind of work by first request, then by cell id', async () => {
      const { backfill, ledger } = buildRun({
        cells: cellsOf(
          WeatherCellMother.registered({
            cell: 'b',
            firstRequestedAt: requestedAt(5)
          }),
          WeatherCellMother.registered({
            cell: 'a',
            firstRequestedAt: requestedAt(5)
          }),
          WeatherCellMother.registered({
            cell: 'c',
            firstRequestedAt: requestedAt(1)
          })
        )
      });

      await backfill.execute();

      expect(cellsServedFor(ledger, 'firstYear')).toEqual(['c', 'a', 'b']);
      expect(cellsServedFor(ledger, 'extension')).toEqual(['c', 'a', 'b']);
    });
  });

  describe('chunks', () => {
    it('ends the first chunk of a new cell at the latest finalized day', async () => {
      const { backfill, provider } = buildRun({
        cells: cellsOf(WeatherCellMother.registered())
      });

      await backfill.execute();

      expect(provider.requests[0]?.to).toBe(L);
    });

    it('asks the archive at the coordinates of the cell being filled', async () => {
      const { backfill, provider } = buildRun({
        cells: cellsOf(
          WeatherCellMother.registered({
            coordinates: { latitude: 37.3891, longitude: -5.9845 }
          })
        )
      });

      await backfill.execute();

      const askedAt = new Set(
        provider.requests.map(
          ({ latitude, longitude }) => `${latitude},${longitude}`
        )
      );
      expect(askedAt).toEqual(new Set(['37.3891,-5.9845']));
    });

    it.each([90, 30])(
      'never asks for more than %i days in one request',
      async (chunkDays) => {
        const { backfill, provider } = buildRun({
          cells: cellsOf(WeatherCellMother.registered()),
          chunkDays
        });

        await backfill.execute();

        for (const { from, to } of provider.requests) {
          expect(civilDaysInclusive(from, to)).toBeLessThanOrEqual(chunkDays);
        }
      }
    );

    it('asks for base measurements on the extension and agronomic ones otherwise', async () => {
      const { backfill, provider, ledger } = buildRun({
        cells: cellsOf(
          WeatherCellMother.registered(),
          WeatherCellMother.withLegacyMeasurementSet(HORIZON, {
            cell: 'ezjmgu'
          })
        )
      });

      await backfill.execute();

      const scopes = provider.requests.map(({ measurements }) => measurements);
      expect(scopes).toEqual(
        worksOf(ledger).map((work) =>
          work === 'extension' ? 'base' : 'agronomic'
        )
      );
      expect(new Set(scopes)).toEqual(new Set(['agronomic', 'base']));
    });

    it('never overwrites a stored day with an extension day', async () => {
      const storedDays = DailyWeatherRecordMother.between({
        cell: 'ezjmgt',
        from: day(-400),
        to: day(-400),
        temperatureOn: () => ({ min: -3, max: 30 }),
        agronomic: true
      });
      const [storedDay] = storedDays;
      const history = new InMemoryWeatherHistoryRepository(storedDays);
      const { backfill } = buildRun({
        cells: cellsOf(WeatherCellMother.withCompleteFirstYear(HORIZON)),
        history
      });

      await backfill.execute();

      expect(history.storedDay('ezjmgt', day(-400))).toBe(storedDay);
      expect(history.storedDay('ezjmgt', day(-401))?.agronomy).toBeUndefined();
      expect(history.storedDay('ezjmgt', day(-401))?.temperature).toEqual({
        min: 5,
        max: 15,
        mean: 10
      });
    });

    it('re-captures the whole window backwards, each chunk in its scope, and stamps the current measurement set', async () => {
      const legacy = WeatherCellMother.withLegacyMeasurementSet(HORIZON);
      const cells = cellsOf(
        WeatherCell.fromPrimitives({
          ...legacy.toPrimitives(),
          coveredFrom: day(-500),
          extendedFrom: HORIZON.fiveYearStart
        })
      );
      const { backfill, provider, history } = buildRun({ cells });

      await backfill.execute();

      const oldestDays = await history.findInRange(
        'ezjmgt',
        HORIZON.fiveYearStart,
        HORIZON.fiveYearStart
      );
      expect(oldestDays.map(({ humidHours }) => humidHours)).toEqual([4]);
      const agronomic = provider.requests.filter(
        ({ measurements }) => measurements === 'agronomic'
      );
      const base = provider.requests.filter(
        ({ measurements }) => measurements === 'base'
      );
      expect(agronomic[0]?.to).toBe(L);
      expect(agronomic.at(-1)?.from).toBe(day(-500));
      expect(base[0]?.to).toBe(day(-501));
      expect(base.at(-1)?.from).toBe(HORIZON.fiveYearStart);
      expect(cells.stored('ezjmgt')?.toPrimitives()).toEqual(
        expect.objectContaining({ measurementSet: WEATHER_MEASUREMENT_SET })
      );
      expect(cells.stored('ezjmgt')?.toPrimitives()).not.toHaveProperty(
        'recapturedFrom'
      );
    });
  });

  describe('resuming', () => {
    it('resumes after the last completed chunk and never asks again for a stored day', async () => {
      const clock = new FakeClock(NOW);
      const cells = cellsOf(WeatherCellMother.registered());
      const ledger = new InMemoryArchiveSpendingRepository();
      const history = new InMemoryWeatherHistoryRepository();
      const limits = { perMinute: 40, perHour: 40, perDay: 5_000 };
      const firstRun = buildRun({ cells, clock, ledger, history, limits });

      await firstRun.backfill.execute();
      const coveredAfterFirstRun = cells.stored('ezjmgt')?.toPrimitives();
      clock.advance(HOUR);
      const secondRun = buildRun({ cells, clock, ledger, history, limits });
      await secondRun.backfill.execute();

      expect(firstRun.provider.requests).toHaveLength(2);
      expect(coveredAfterFirstRun?.coveredFrom).toBe(day(-179));
      expect(secondRun.provider.requests[0]).toEqual(
        expect.objectContaining({ from: day(-269), to: day(-180) })
      );
      const askedTwice = datesRequested(secondRun.provider).filter((date) =>
        datesRequested(firstRun.provider).includes(date)
      );
      expect(askedTwice).toEqual([]);
    });

    it('asks again in a later run for a chunk that failed', async () => {
      const cells = cellsOf(WeatherCellMother.registered());
      const failing = new RecordingWeatherArchiveProvider();
      failing.rejectWhen(
        ({ from }) => from === day(-179),
        new WeatherProviderUnavailableError()
      );

      await buildRun({ cells, provider: failing }).backfill.execute();
      const retry = buildRun({ cells });
      await retry.backfill.execute();

      expect(retry.provider.requests[0]).toEqual(
        expect.objectContaining({ from: day(-179), to: day(-90) })
      );
    });
  });

  describe('budget', () => {
    it('waits within the run when only the minute is full', async () => {
      const cells = cellsOf(WeatherCellMother.registered());
      const { backfill, clock } = buildRun({
        cells,
        limits: { perMinute: 20, perHour: 2_500, perDay: 5_000 }
      });

      await backfill.execute();

      expect(clock.sleeps.length).toBeGreaterThan(0);
      expect(cells.stored('ezjmgt')?.hasFiveYearHistory(HORIZON)).toBe(true);
    });

    it('stops sending when the hour runs out', async () => {
      const { backfill, provider } = buildRun({
        cells: cellsOf(WeatherCellMother.registered()),
        limits: { perMinute: 40, perHour: 40, perDay: 5_000 }
      });

      await backfill.execute();

      expect(provider.requests).toHaveLength(2);
    });

    it('stops sending when the day runs out', async () => {
      const ledger = new InMemoryArchiveSpendingRepository();
      await ledger.record(spentEarlier(4_990));
      const { backfill, provider } = buildRun({
        cells: cellsOf(WeatherCellMother.registered()),
        ledger
      });

      await backfill.execute();

      expect(provider.requests).toEqual([]);
    });
  });

  describe('failures', () => {
    it('ends the archive requests of the run when the provider rate-limits it and keeps the completed chunks', async () => {
      const cells = cellsOf(
        WeatherCellMother.registered({
          cell: 'a',
          firstRequestedAt: requestedAt(1)
        }),
        WeatherCellMother.registered({
          cell: 'b',
          firstRequestedAt: requestedAt(2)
        })
      );
      const provider = new RecordingWeatherArchiveProvider();
      provider.rejectWhen(
        ({ from }) => from === day(-179),
        new WeatherProviderRateLimitedError()
      );
      const { backfill, ledger, logger } = buildRun({ cells, provider });

      await backfill.execute();

      expect(provider.requests).toHaveLength(2);
      expect(ledger.entries()).toHaveLength(2);
      expect(cells.stored('a')?.toPrimitives().coveredFrom).toBe(day(-89));
      expect(cells.stored('b')?.toPrimitives()).not.toHaveProperty('coveredTo');
      expect(warnMessages(logger)).toContain(
        'Weather archive rate limited by the provider; archive requests stop for this run'
      );
      expect(infoMessages(logger)).toContain(RUN_ENDED);
    });

    it('skips the rest of a cell after another failure, counts its cost and goes on with the next cell', async () => {
      const cells = cellsOf(
        WeatherCellMother.registered({
          cell: 'a',
          firstRequestedAt: requestedAt(1)
        }),
        WeatherCellMother.registered({
          cell: 'b',
          firstRequestedAt: requestedAt(2)
        })
      );
      const provider = new RecordingWeatherArchiveProvider();
      provider.rejectWhen(
        ({ from }) => from === day(-179),
        new WeatherProviderUnavailableError(),
        1
      );
      const { backfill, ledger, logger } = buildRun({ cells, provider });

      await backfill.execute();

      expect(logger.warn).toHaveBeenCalledWith(
        'Weather backfill skipped for a cell',
        expect.any(WeatherProviderUnavailableError),
        { cell: 'a', work: 'firstYear', from: day(-179), to: day(-90) }
      );
      expect(cells.stored('a')?.toPrimitives().coveredFrom).toBe(day(-89));
      expect(ledger.entries().filter(({ cell }) => cell === 'a')).toHaveLength(
        2
      );
      expect(cells.stored('b')?.hasFiveYearHistory(HORIZON)).toBe(true);
    });
  });

  describe('run logs', () => {
    it('logs the start and a summary of the cost and the pending work', async () => {
      const { backfill, logger } = buildRun({
        cells: cellsOf(
          WeatherCellMother.registered(),
          WeatherCellMother.withFiveYearHistory(HORIZON, { cell: 'ezjmgu' })
        )
      });

      await backfill.execute();

      expect(
        loggedFields(logger.info.mock.calls, 'Weather backfill run started')
      ).toEqual({ cells: 2 });
      expect(loggedFields(logger.info.mock.calls, RUN_ENDED)).toEqual({
        callsSpent: 176.5,
        callsLeftToday: 4823.5,
        cellsPendingNewDays: 0,
        cellsPendingFirstYear: 0,
        cellsPendingRecapture: 0,
        cellsPendingExtension: 0
      });
      expect(warnMessages(logger)).toEqual([]);
    });

    it('warns when the budget ran out before new days were stored', async () => {
      const ledger = new InMemoryArchiveSpendingRepository();
      await ledger.record(spentEarlier(4_999));
      const { backfill, logger } = buildRun({
        cells: cellsOf(
          WeatherCellMother.withFiveYearHistory(THREE_DAYS_EARLIER)
        ),
        ledger
      });

      await backfill.execute();

      expect(loggedFields(logger.info.mock.calls, RUN_ENDED)).toMatchObject({
        callsSpent: 0,
        callsLeftToday: 1,
        cellsPendingNewDays: 1
      });
      expect(loggedFields(logger.warn.mock.calls, NEW_DAYS_PENDING)).toEqual({
        cells: 1
      });
    });

    it('warns about pending new days without blaming the budget when the provider fails', async () => {
      const provider = new RecordingWeatherArchiveProvider();
      provider.rejectWhen(() => true, new WeatherProviderUnavailableError());
      const { backfill, logger } = buildRun({
        cells: cellsOf(
          WeatherCellMother.withFiveYearHistory(THREE_DAYS_EARLIER)
        ),
        provider
      });

      await backfill.execute();

      expect(loggedFields(logger.warn.mock.calls, NEW_DAYS_PENDING)).toEqual({
        cells: 1
      });
      expect(new Set(warnMessages(logger))).toEqual(
        new Set(['Weather backfill skipped for a cell', NEW_DAYS_PENDING])
      );
    });
  });

  describe('a cell stored before this feature', () => {
    const lastBackfill = new Date('2026-11-21T06:00:00.000Z');

    it('gets only its five-year extension and keeps its stored days', async () => {
      const storedDays = DailyWeatherRecordMother.between({
        cell: 'ezdpye',
        from: '2025-11-17',
        to: '2026-11-16',
        agronomic: true
      });
      const history = new InMemoryWeatherHistoryRepository(storedDays);
      const cells = cellsOf(WeatherCellMother.storedBeforeThisFeature());
      const { backfill, provider, ledger } = buildRun({
        cells,
        history,
        clock: new FakeClock(lastBackfill)
      });

      await backfill.execute();

      expect(new Set(worksOf(ledger))).toEqual(new Set(['extension']));
      expect(provider.totalCost()).toBeCloseTo(104.4, 1);
      const untouched = storedDays.filter(
        (record: DailyWeatherRecord) =>
          history.storedDay('ezdpye', record.date) === record
      );
      expect(untouched).toHaveLength(storedDays.length);
      expect(
        cells
          .stored('ezdpye')
          ?.hasFiveYearHistory(ArchiveHorizon.at(lastBackfill))
      ).toBe(true);
    });
  });
});
