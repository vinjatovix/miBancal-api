import { beforeAll, describe, expect, it } from '@jest/globals';

import { RefreshDueClimatologies } from '../../../../../src/Contexts/Weather/Climatology/application/RefreshDueClimatologies.js';
import { ArchiveSpendingGate } from '../../../../../src/Contexts/Weather/History/application/ArchiveSpendingGate.js';
import { BackfillDueCells } from '../../../../../src/Contexts/Weather/History/application/BackfillDueCells.js';
import {
  ARCHIVE_WORK_PRIORITY,
  ArchiveHorizon,
  type ArchiveBudgetLimits,
  type ArchiveSpendingEntry
} from '../../../../../src/Contexts/Weather/History/domain/index.js';
import { fakeLogger } from '../../../shared/infrastructure/mailer/fakeLogger.js';
import { InMemoryCellClimatologyRepository } from '../../Climatology/__mocks__/InMemoryCellClimatologyRepository.js';
import { FakeClock } from '../__mocks__/FakeClock.js';
import { InMemoryArchiveSpendingRepository } from '../__mocks__/InMemoryArchiveSpendingRepository.js';
import { InMemoryWeatherCellRepository } from '../__mocks__/InMemoryWeatherCellRepository.js';
import { InMemoryWeatherHistoryRepository } from '../__mocks__/InMemoryWeatherHistoryRepository.js';
import { RecordingWeatherArchiveProvider } from '../__mocks__/RecordingWeatherArchiveProvider.js';
import { WeatherCellMother } from '../domain/WeatherCellMother.js';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const RUN_INTERVAL = 6 * HOUR;
const RUNS_PER_RESTART = 3;
const MAX_SIMULATED_DAYS = 14;
const CELL_COUNT = 200;
const START = new Date('2026-11-25T00:00:00.000Z');
const LIMITS: ArchiveBudgetLimits = {
  perMinute: 300,
  perHour: 2_500,
  perDay: 5_000
};
const ROUNDING_SLACK = 1e-9;

type Simulation = {
  ledger: InMemoryArchiveSpendingRepository;
  provider: RecordingWeatherArchiveProvider;
  runs: ArchiveSpendingEntry[][];
  completedAfterDays: number | undefined;
};

const everyCellHasATable = async (
  cells: InMemoryWeatherCellRepository,
  climatologies: InMemoryCellClimatologyRepository
): Promise<boolean> => {
  const computed = await climatologies.findComputedAtByCell();
  return cells.storedCells().every((cell) => computed.has(cell.cell));
};

const burstOfCells = (): InMemoryWeatherCellRepository =>
  new InMemoryWeatherCellRepository(
    Array.from({ length: CELL_COUNT }, (_, index) =>
      WeatherCellMother.registered({
        cell: `cell${String(index).padStart(3, '0')}`,
        firstRequestedAt: new Date(START.getTime() - (CELL_COUNT - index))
      })
    )
  );

const everyCellHasFiveYears = (
  cells: InMemoryWeatherCellRepository,
  now: Date
): boolean => {
  const horizon = ArchiveHorizon.at(now);
  return cells.storedCells().every((cell) => cell.hasFiveYearHistory(horizon));
};

const simulateBurst = async (): Promise<Simulation> => {
  const clock = new FakeClock(START);
  const cells = burstOfCells();
  const ledger = new InMemoryArchiveSpendingRepository();
  const history = new InMemoryWeatherHistoryRepository();
  const provider = new RecordingWeatherArchiveProvider({ agronomy: false });
  const climatologies = new InMemoryCellClimatologyRepository();
  const refresh = new RefreshDueClimatologies({
    weatherCellRepository: cells,
    weatherHistoryRepository: history,
    cellClimatologyRepository: climatologies,
    clock: clock.now,
    logger: fakeLogger()
  });
  const startWorker = (): BackfillDueCells =>
    new BackfillDueCells({
      weatherArchiveProvider: provider,
      weatherHistoryRepository: history,
      weatherCellRepository: cells,
      archiveSpendingGate: new ArchiveSpendingGate({
        archiveSpendingRepository: ledger,
        clock: clock.now,
        sleep: clock.sleep,
        archiveBudgetLimits: LIMITS
      }),
      archiveChunkDays: 90,
      clock: clock.now,
      logger: fakeLogger()
    });

  const runs: ArchiveSpendingEntry[][] = [];
  const maxRuns = (MAX_SIMULATED_DAYS * DAY) / RUN_INTERVAL;
  let worker = startWorker();

  for (let run = 0; run < maxRuns; run += 1) {
    clock.advance(START.getTime() + run * RUN_INTERVAL - clock.now().getTime());
    if (run % RUNS_PER_RESTART === 0) {
      worker = startWorker();
    }
    const recordedBefore = ledger.entries().length;
    await worker.execute();
    await refresh.execute();
    runs.push(ledger.entries().slice(recordedBefore));

    if (
      everyCellHasFiveYears(cells, clock.now()) &&
      (await everyCellHasATable(cells, climatologies))
    ) {
      return {
        ledger,
        provider,
        runs,
        completedAfterDays: (clock.now().getTime() - START.getTime()) / DAY
      };
    }
  }

  return { ledger, provider, runs, completedAfterDays: undefined };
};

const highestSpendInWindow = (
  entries: ReadonlyArray<ArchiveSpendingEntry>,
  windowMs: number
): number => {
  const ordered = [...entries].sort((a, b) => a.at.getTime() - b.at.getTime());
  let oldest = 0;
  let inWindow = 0;
  let highest = 0;
  for (const entry of ordered) {
    inWindow += entry.cost;
    while (
      entry.at.getTime() - (ordered[oldest]?.at.getTime() ?? 0) >=
      windowMs
    ) {
      inWindow -= ordered[oldest]?.cost ?? 0;
      oldest += 1;
    }
    highest = Math.max(highest, inWindow);
  }
  return highest;
};

const priorityOf = (entry: ArchiveSpendingEntry): number =>
  ARCHIVE_WORK_PRIORITY.indexOf(entry.work);

const goesBackToHigherPriority = (run: ArchiveSpendingEntry[]): boolean =>
  run.some(
    (entry, index) =>
      index > 0 && priorityOf(entry) < priorityOf(run[index - 1] ?? entry)
  );

describe('Backfill burst of new cells', () => {
  let simulation: Simulation;

  beforeAll(async () => {
    simulation = await simulateBurst();
  });

  it.each([
    ['60 seconds', MINUTE, LIMITS.perMinute],
    ['60 minutes', HOUR, LIMITS.perHour],
    ['24 hours', DAY, LIMITS.perDay]
  ])(
    'never spends more than the budget of any %s',
    (_window, windowMs, limit) => {
      expect(
        highestSpendInWindow(simulation.ledger.entries(), windowMs)
      ).toBeLessThanOrEqual(limit + ROUNDING_SLACK);
    }
  );

  it('never goes back to a higher priority within a run', () => {
    expect(simulation.runs.filter(goesBackToHigherPriority)).toEqual([]);
  });

  it('gives every cell five years of history and a table within the days the total cost needs', () => {
    const bound =
      Math.ceil(simulation.provider.totalCost() / LIMITS.perDay) + 1;

    expect(simulation.completedAfterDays).toBeDefined();
    expect(simulation.completedAfterDays).toBeLessThanOrEqual(bound);
  });

  it('records one spending entry per request sent', () => {
    expect(simulation.ledger.entries()).toHaveLength(
      simulation.provider.requests.length
    );
  });
});
