import { describe, expect, it, jest } from '@jest/globals';

import { BackfillDueCells } from '../../../../../src/Contexts/Weather/History/application/BackfillDueCells.js';
import {
  DailyWeatherRecord,
  WEATHER_MEASUREMENT_SET,
  type ArchiveDay,
  type WeatherArchiveProvider,
  type WeatherCellPrimitives,
  type WeatherCellRepository,
  type WeatherHistoryRepository
} from '../../../../../src/Contexts/Weather/History/domain/index.js';
import { fakeLogger } from '../../../shared/infrastructure/mailer/fakeLogger.js';
import { AgronomicMeasurementsMother } from '../../shared/domain/AgronomicMeasurementsMother.js';

const coordinates = { latitude: 40.4168, longitude: -3.7038 };
const NOW = new Date('2026-11-20T00:00:00.000Z');
const LATEST_FINALIZED = '2026-11-15';

const cell = (
  overrides: Partial<WeatherCellPrimitives> = {}
): WeatherCellPrimitives => ({
  cell: 'ezjmgt',
  coordinates,
  firstRequestedAt: NOW,
  lastRequestedAt: NOW,
  measurementSet: WEATHER_MEASUREMENT_SET,
  ...overrides
});

const archiveDays = (dates: string[]): ArchiveDay[] =>
  dates.map((date) => ({
    date,
    temperature: { max: 15, min: 5 },
    agronomy: AgronomicMeasurementsMother.stored(),
    timezone: 'Europe/Madrid'
  }));

const buildArchive = (days: ArchiveDay[]) => {
  const fetchArchive = jest.fn((_req?: unknown): Promise<ArchiveDay[]> =>
    Promise.resolve(days)
  );
  return { fetchArchive };
};

const buildHistory = () => {
  const upsert = jest.fn((_record?: unknown): Promise<void> =>
    Promise.resolve()
  );
  const findInRange = jest.fn(() => Promise.resolve([]));
  return { upsert, findInRange };
};

const buildCellRepo = (cells: WeatherCellPrimitives[]) => {
  const register = jest.fn((_cell?: unknown): Promise<void> =>
    Promise.resolve()
  );
  const findAll = jest.fn((): Promise<WeatherCellPrimitives[]> =>
    Promise.resolve(cells)
  );
  const markBackfilled = jest.fn((_update?: unknown): Promise<void> =>
    Promise.resolve()
  );
  return { register, findAll, markBackfilled };
};

const buildUseCase = (
  archive: WeatherArchiveProvider,
  history: WeatherHistoryRepository,
  cells: WeatherCellRepository
): BackfillDueCells =>
  new BackfillDueCells({
    weatherArchiveProvider: archive,
    weatherHistoryRepository: history,
    weatherCellRepository: cells,
    clock: () => NOW,
    logger: fakeLogger()
  });

describe('BackfillDueCells', () => {
  it('fetches the window up to the finalized day and upserts each stored day', async () => {
    const archive = buildArchive(
      archiveDays([
        '2026-11-11',
        '2026-11-12',
        '2026-11-13',
        '2026-11-14',
        '2026-11-15'
      ])
    );
    const history = buildHistory();
    const cellRepo = buildCellRepo([cell({ coveredTo: '2026-11-10' })]);

    await buildUseCase(archive, history, cellRepo).execute();

    expect(archive.fetchArchive).toHaveBeenCalledWith(
      expect.objectContaining({ from: '2026-11-11', to: LATEST_FINALIZED })
    );
    expect(history.upsert).toHaveBeenCalledTimes(5);
    expect(cellRepo.markBackfilled).toHaveBeenCalledWith(
      expect.objectContaining({ coveredTo: LATEST_FINALIZED })
    );
  });

  it('leaves days inside the ERA5 finalization lag for a later tick', async () => {
    const archive = buildArchive(archiveDays(['2026-11-15']));
    const cellRepo = buildCellRepo([cell({ coveredTo: '2026-11-14' })]);

    await buildUseCase(archive, buildHistory(), cellRepo).execute();

    const [[request]] = (archive.fetchArchive as jest.Mock).mock.calls as [
      [{ to: string }]
    ];
    expect(request.to).toBe(LATEST_FINALIZED);
    expect(request.to < '2026-11-20').toBe(true);
  });

  it('skips a cell already covered up to the finalized day', async () => {
    const archive = buildArchive(archiveDays([]));
    const cellRepo = buildCellRepo([cell({ coveredTo: LATEST_FINALIZED })]);

    await buildUseCase(archive, buildHistory(), cellRepo).execute();

    expect(archive.fetchArchive).not.toHaveBeenCalled();
    expect(cellRepo.markBackfilled).not.toHaveBeenCalled();
  });

  it.each([
    ['absent', undefined],
    ['older than the current set', 1]
  ])(
    'fully re-captures a covered cell whose measurement set is %s',
    async (_label, measurementSet) => {
      const archive = buildArchive(archiveDays(['2026-11-14', '2026-11-15']));
      const { measurementSet: _current, ...legacy } = cell({
        coveredFrom: '2026-11-01',
        coveredTo: LATEST_FINALIZED
      });
      const cellRepo = buildCellRepo([
        measurementSet === undefined ? legacy : { ...legacy, measurementSet }
      ]);

      await buildUseCase(archive, buildHistory(), cellRepo).execute();

      expect(archive.fetchArchive).toHaveBeenCalledWith(
        expect.objectContaining({ from: '2026-11-01', to: LATEST_FINALIZED })
      );
      expect(cellRepo.markBackfilled).toHaveBeenCalledWith(
        expect.objectContaining({
          coveredFrom: '2026-11-01',
          coveredTo: LATEST_FINALIZED,
          measurementSet: WEATHER_MEASUREMENT_SET
        })
      );
    }
  );

  it('fetches only the incremental window for a cell on the current measurement set', async () => {
    const archive = buildArchive(archiveDays(['2026-11-15']));
    const cellRepo = buildCellRepo([
      cell({ coveredFrom: '2026-11-01', coveredTo: '2026-11-14' })
    ]);

    await buildUseCase(archive, buildHistory(), cellRepo).execute();

    expect(archive.fetchArchive).toHaveBeenCalledWith(
      expect.objectContaining({ from: '2026-11-15', to: LATEST_FINALIZED })
    );
  });

  it('stores the agronomic measurements and timezone of each captured day', async () => {
    const archive = buildArchive(archiveDays(['2026-11-15']));
    const history = buildHistory();
    const cellRepo = buildCellRepo([cell({ coveredTo: '2026-11-14' })]);

    await buildUseCase(archive, history, cellRepo).execute();

    const [[stored]] = history.upsert.mock.calls as [[DailyWeatherRecord]];
    expect(stored.agronomy).toEqual(AgronomicMeasurementsMother.stored());
    expect(stored.timezone).toBe('Europe/Madrid');
  });
});
