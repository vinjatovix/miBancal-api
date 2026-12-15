import type { Db } from 'mongodb';

import { up as createWeatherCollections } from '../../../../../migrations/scripts/20261120120000-create-weather-collections.js';
import { up as createClimatologyCollections } from '../../../../../migrations/scripts/20261125120000-create-weather-climatology-collections.js';
import { ArchiveSpendingGate } from '../../../../../src/Contexts/Weather/History/application/ArchiveSpendingGate.js';
import { BackfillDueCells } from '../../../../../src/Contexts/Weather/History/application/BackfillDueCells.js';
import {
  ArchiveHorizon,
  type ArchiveBudgetLimits,
  type ArchiveSpendingEntry
} from '../../../../../src/Contexts/Weather/History/domain/index.js';
import { MongoArchiveSpendingRepository } from '../../../../../src/Contexts/Weather/History/infrastructure/persistence/MongoArchiveSpendingRepository.js';
import { MongoWeatherCellRepository } from '../../../../../src/Contexts/Weather/History/infrastructure/persistence/MongoWeatherCellRepository.js';
import { MongoWeatherHistoryRepository } from '../../../../../src/Contexts/Weather/History/infrastructure/persistence/MongoWeatherHistoryRepository.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { fakeLogger } from '../../../shared/infrastructure/mailer/fakeLogger.js';
import { FakeClock } from '../__mocks__/FakeClock.js';
import { RecordingWeatherArchiveProvider } from '../__mocks__/RecordingWeatherArchiveProvider.js';
import { WeatherCellMother } from '../domain/WeatherCellMother.js';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const CELL_COUNT = 5;
const ROUNDING_SLACK = 1e-9;
const DEFAULT_LIMITS: ArchiveBudgetLimits = {
  perMinute: 300,
  perHour: 2_500,
  perDay: 5_000
};
const SMALL_LIMITS: ArchiveBudgetLimits = {
  perMinute: 60,
  perHour: 60,
  perDay: 60
};

// Real time, because the spending collection expires entries through a TTL index.
const startOfCurrentMinute = (): Date =>
  new Date(Math.floor(Date.now() / MINUTE) * MINUTE);

const totalCost = (entries: ArchiveSpendingEntry[]): number =>
  entries.reduce((sum, { cost }) => sum + cost, 0);

describe('Weather backfill across separate runs (integration)', () => {
  let context: DbTestContext;
  let db: Db;

  const spendingRepository = (): MongoArchiveSpendingRepository =>
    new MongoArchiveSpendingRepository({ db });

  const cellRepository = (): MongoWeatherCellRepository =>
    new MongoWeatherCellRepository({ db });

  const trackCells = async (now: Date): Promise<void> => {
    const cells = Array.from({ length: CELL_COUNT }, (_, index) =>
      WeatherCellMother.registered({
        cell: `ezjmg${String(index)}`,
        firstRequestedAt: new Date(now.getTime() - (CELL_COUNT - index))
      })
    );
    for (const cell of cells) {
      await cellRepository().register({
        cell: cell.cell,
        coordinates: cell.coordinates,
        now: cell.firstRequestedAt
      });
    }
  };

  const freshRun = (
    clock: FakeClock,
    limits: ArchiveBudgetLimits
  ): {
    backfill: BackfillDueCells;
    provider: RecordingWeatherArchiveProvider;
  } => {
    const provider = new RecordingWeatherArchiveProvider();
    const backfill = new BackfillDueCells({
      weatherArchiveProvider: provider,
      weatherHistoryRepository: new MongoWeatherHistoryRepository({ db }),
      weatherCellRepository: cellRepository(),
      archiveSpendingGate: new ArchiveSpendingGate({
        archiveSpendingRepository: spendingRepository(),
        clock: clock.now,
        sleep: clock.sleep,
        archiveBudgetLimits: limits
      }),
      archiveChunkDays: 90,
      clock: clock.now,
      logger: fakeLogger()
    });
    return { backfill, provider };
  };

  const recordEarlierSpending = (
    now: Date,
    msAgo: number,
    cost: number
  ): Promise<void> =>
    spendingRepository().record({
      at: new Date(now.getTime() - msAgo),
      cost,
      cell: 'ezjmg0',
      work: 'firstYear'
    });

  const spendingSince = (since: Date): Promise<ArchiveSpendingEntry[]> =>
    spendingRepository().findSince(since);

  const cellsStillMissingTheirFirstYear = async (
    now: Date
  ): Promise<number> => {
    const horizon = ArchiveHorizon.at(now);
    const cells = await cellRepository().findAll();
    return cells.filter((cell) => cell.needs('firstYear', horizon)).length;
  };

  beforeAll(async () => {
    context = await createDbTestContext();
    db = context.db;
    await createWeatherCollections(db);
    await createClimatologyCollections(db);
  });

  beforeEach(async () => {
    await context.reset();
  });

  afterAll(async () => {
    await context.close();
  });

  it('a daily budget used up by spending recorded earlier blocks every archive request of a new run, which still completes normally', async () => {
    const start = startOfCurrentMinute();
    const clock = new FakeClock(start);
    await trackCells(start);
    const halfOfTheDay = DEFAULT_LIMITS.perDay / 2;
    await recordEarlierSpending(start, 5 * HOUR, halfOfTheDay);
    await recordEarlierSpending(start, 3 * HOUR, halfOfTheDay);
    const { backfill, provider } = freshRun(clock, DEFAULT_LIMITS);

    await expect(backfill.execute()).resolves.toBeUndefined();

    expect(provider.requests).toHaveLength(0);
    expect(await cellsStillMissingTheirFirstYear(clock.now())).toBe(CELL_COUNT);
  });

  it('two runs one after the other never exceed the hour and day limits together', async () => {
    const start = startOfCurrentMinute();
    const clock = new FakeClock(start);
    await trackCells(start);
    const firstRun = freshRun(clock, SMALL_LIMITS);

    await firstRun.backfill.execute();
    const spentByFirstRun = totalCost(await spendingSince(start));
    clock.advance(MINUTE);
    const secondRun = freshRun(clock, SMALL_LIMITS);
    await secondRun.backfill.execute();

    const recorded = totalCost(await spendingSince(start));
    const sentByBoth =
      firstRun.provider.totalCost() + secondRun.provider.totalCost();
    expect(spentByFirstRun).toBeGreaterThan(0);
    expect(await cellsStillMissingTheirFirstYear(clock.now())).toBeGreaterThan(
      0
    );
    expect(recorded).toBeLessThanOrEqual(SMALL_LIMITS.perHour + ROUNDING_SLACK);
    expect(sentByBoth).toBeLessThanOrEqual(
      SMALL_LIMITS.perDay + ROUNDING_SLACK
    );
    expect(secondRun.provider.totalCost()).toBeLessThanOrEqual(
      SMALL_LIMITS.perDay - spentByFirstRun + ROUNDING_SLACK
    );
  });
});
