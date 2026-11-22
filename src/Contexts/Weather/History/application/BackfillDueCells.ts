import { Coordinates } from '../../../shared/domain/spatial/index.js';
import type { AppLogger } from '../../../shared/plugins/index.js';
import {
  DailyWeatherRecord,
  needsFullRecapture,
  WEATHER_MEASUREMENT_SET,
  type ArchiveDay,
  type WeatherArchiveProvider,
  type WeatherCellPrimitives,
  type WeatherCellRepository,
  type WeatherHistoryRepository
} from '../domain/index.js';

export const ERA5_FINALIZATION_LAG_DAYS = 5;
export const BACKFILL_INITIAL_WINDOW_DAYS = 365;

const MS_PER_DAY = 86_400_000;

const toCivilDay = (date: Date): string => date.toISOString().slice(0, 10);

const addDays = (civilDay: string, delta: number): string =>
  toCivilDay(
    new Date(Date.parse(`${civilDay}T00:00:00.000Z`) + delta * MS_PER_DAY)
  );

const initialWindowStart = (latestFinalized: string): string =>
  addDays(latestFinalized, -(BACKFILL_INITIAL_WINDOW_DAYS - 1));

const backfillStart = (
  cell: WeatherCellPrimitives,
  latestFinalized: string
): string => {
  if (cell.coveredTo === undefined) {
    return initialWindowStart(latestFinalized);
  }
  if (needsFullRecapture(cell)) {
    return cell.coveredFrom ?? initialWindowStart(latestFinalized);
  }
  return addDays(cell.coveredTo, 1);
};

export type BackfillDueCellsDependencies = {
  weatherArchiveProvider: WeatherArchiveProvider;
  weatherHistoryRepository: WeatherHistoryRepository;
  weatherCellRepository: WeatherCellRepository;
  clock: () => Date;
  logger: AppLogger;
};

export class BackfillDueCells {
  private readonly weatherArchiveProvider: WeatherArchiveProvider;
  private readonly weatherHistoryRepository: WeatherHistoryRepository;
  private readonly weatherCellRepository: WeatherCellRepository;
  private readonly clock: () => Date;
  private readonly logger: AppLogger;

  constructor({
    weatherArchiveProvider,
    weatherHistoryRepository,
    weatherCellRepository,
    clock,
    logger
  }: BackfillDueCellsDependencies) {
    this.weatherArchiveProvider = weatherArchiveProvider;
    this.weatherHistoryRepository = weatherHistoryRepository;
    this.weatherCellRepository = weatherCellRepository;
    this.clock = clock;
    this.logger = logger;
  }

  async execute(): Promise<void> {
    const now = this.clock();
    const latestFinalized = addDays(
      toCivilDay(now),
      -ERA5_FINALIZATION_LAG_DAYS
    );
    const cells = await this.weatherCellRepository.findAll();

    this.logger.info(`Weather backfill tick started for ${cells.length} cells`);

    for (const cell of cells) {
      await this.backfillCell(cell, latestFinalized, now);
    }

    this.logger.info('Weather backfill tick completed');
  }

  private async backfillCell(
    cell: WeatherCellPrimitives,
    latestFinalized: string,
    now: Date
  ): Promise<void> {
    const start = backfillStart(cell, latestFinalized);

    if (start > latestFinalized) {
      return;
    }

    try {
      const days = await this.weatherArchiveProvider.fetchArchive({
        coordinates: Coordinates.fromPrimitives(cell.coordinates),
        from: start,
        to: latestFinalized
      });

      await this.storeDays(cell, days);
      await this.weatherCellRepository.markBackfilled({
        cell: cell.cell,
        coveredFrom: cell.coveredFrom ?? start,
        coveredTo: latestFinalized,
        measurementSet: WEATHER_MEASUREMENT_SET,
        now
      });
    } catch {
      this.logger.warn(`Weather backfill skipped for cell ${cell.cell}`);
    }
  }

  private async storeDays(
    cell: WeatherCellPrimitives,
    days: ArchiveDay[]
  ): Promise<void> {
    for (const day of days) {
      const record = DailyWeatherRecord.capture({
        cell: cell.cell,
        date: day.date,
        coordinates: cell.coordinates,
        measurements: {
          temperature: day.temperature,
          ...(day.precipitationTotal !== undefined
            ? { precipitationTotal: day.precipitationTotal }
            : {}),
          ...(day.agronomy !== undefined ? { agronomy: day.agronomy } : {})
        },
        timezone: day.timezone,
        source: 'archive',
        clock: () => this.clock()
      });

      if (record.hasMeasurements()) {
        await this.weatherHistoryRepository.upsert(record);
      }
    }
  }
}
