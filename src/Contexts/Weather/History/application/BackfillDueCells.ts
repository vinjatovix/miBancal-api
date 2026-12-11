import { Coordinates } from '../../../shared/domain/spatial/index.js';
import type { AppLogger } from '../../../shared/plugins/index.js';
import { WeatherProviderRateLimitedError } from '../../shared/domain/index.js';
import {
  ARCHIVE_WORK_PRIORITY,
  ArchiveHorizon,
  DailyWeatherRecord,
  type ArchiveChunk,
  type ArchiveDay,
  type ArchiveRequest,
  type ArchiveWork,
  type WeatherArchiveProvider,
  type WeatherCell,
  type WeatherCellRepository,
  type WeatherHistoryRepository
} from '../domain/index.js';
import type { ArchiveSpendingGate } from './ArchiveSpendingGate.js';

type ChunkOutcome = 'stored' | 'skipped' | 'stop';

type BackfillRun = {
  horizon: ArchiveHorizon;
  cells: WeatherCell[];
  skipped: Set<string>;
};

export type BackfillDueCellsDependencies = {
  weatherArchiveProvider: WeatherArchiveProvider;
  weatherHistoryRepository: WeatherHistoryRepository;
  weatherCellRepository: WeatherCellRepository;
  archiveSpendingGate: ArchiveSpendingGate;
  archiveChunkDays: number;
  clock: () => Date;
  logger: AppLogger;
};

const byRequestOrder = (a: WeatherCell, b: WeatherCell): number =>
  a.firstRequestedAt.getTime() - b.firstRequestedAt.getTime() ||
  a.cell.localeCompare(b.cell);

const roundToTenths = (value: number): number => Math.round(value * 10) / 10;

export class BackfillDueCells {
  private readonly weatherArchiveProvider: WeatherArchiveProvider;
  private readonly weatherHistoryRepository: WeatherHistoryRepository;
  private readonly weatherCellRepository: WeatherCellRepository;
  private readonly archiveSpendingGate: ArchiveSpendingGate;
  private readonly chunkDays: number;
  private readonly clock: () => Date;
  private readonly logger: AppLogger;

  constructor({
    weatherArchiveProvider,
    weatherHistoryRepository,
    weatherCellRepository,
    archiveSpendingGate,
    archiveChunkDays,
    clock,
    logger
  }: BackfillDueCellsDependencies) {
    this.weatherArchiveProvider = weatherArchiveProvider;
    this.weatherHistoryRepository = weatherHistoryRepository;
    this.weatherCellRepository = weatherCellRepository;
    this.archiveSpendingGate = archiveSpendingGate;
    this.chunkDays = archiveChunkDays;
    this.clock = clock;
    this.logger = logger;
  }

  async execute(): Promise<void> {
    const horizon = ArchiveHorizon.at(this.clock());
    const cells = (await this.weatherCellRepository.findAll()).sort(
      byRequestOrder
    );
    const run: BackfillRun = { horizon, cells, skipped: new Set() };

    this.logger.info('Weather backfill run started', { cells: cells.length });
    await this.archiveSpendingGate.open();

    try {
      await this.drainInPriorityOrder(run);
    } finally {
      this.logSummary(run);
    }
  }

  private async drainInPriorityOrder(run: BackfillRun): Promise<void> {
    for (const work of ARCHIVE_WORK_PRIORITY) {
      const stopped = await this.drainWork(work, run);
      if (stopped) {
        return;
      }
    }
  }

  private async drainWork(
    work: ArchiveWork,
    run: BackfillRun
  ): Promise<boolean> {
    for (const cell of run.cells) {
      if (run.skipped.has(cell.cell)) {
        continue;
      }
      const outcome = await this.drainCell(work, cell, run.horizon);
      if (outcome === 'stop') {
        return true;
      }
      if (outcome === 'skipped') {
        run.skipped.add(cell.cell);
      }
    }
    return false;
  }

  private async drainCell(
    work: ArchiveWork,
    cell: WeatherCell,
    horizon: ArchiveHorizon
  ): Promise<ChunkOutcome> {
    let chunk = cell.nextChunk(work, horizon, this.chunkDays);
    while (chunk !== undefined) {
      const outcome = await this.runChunk(cell, chunk);
      if (outcome !== 'stored') {
        return outcome;
      }
      chunk = cell.nextChunk(work, horizon, this.chunkDays);
    }
    return 'stored';
  }

  private async runChunk(
    cell: WeatherCell,
    chunk: ArchiveChunk
  ): Promise<ChunkOutcome> {
    const request: ArchiveRequest = {
      coordinates: Coordinates.fromPrimitives(cell.coordinates),
      from: chunk.from,
      to: chunk.to,
      measurements: chunk.measurements
    };
    const admission = await this.archiveSpendingGate.admit({
      cost: this.weatherArchiveProvider.callCost(request),
      cell: cell.cell,
      work: chunk.work
    });
    if (admission === 'stop') {
      return 'stop';
    }

    try {
      const days = await this.weatherArchiveProvider.fetchArchive(request);
      await this.storeChunk(cell, chunk, days);
      cell.completeChunk(chunk, this.clock());
      await this.weatherCellRepository.saveCoverage(cell);
      return 'stored';
    } catch (error) {
      return this.failedChunk(cell, chunk, error);
    }
  }

  private failedChunk(
    cell: WeatherCell,
    chunk: ArchiveChunk,
    error: unknown
  ): ChunkOutcome {
    if (error instanceof WeatherProviderRateLimitedError) {
      this.logger.warn(
        'Weather archive rate limited by the provider; archive requests stop for this run'
      );
      return 'stop';
    }
    this.logger.warn('Weather backfill skipped for a cell', error, {
      cell: cell.cell,
      work: chunk.work,
      from: chunk.from,
      to: chunk.to
    });
    return 'skipped';
  }

  private async storeChunk(
    cell: WeatherCell,
    chunk: ArchiveChunk,
    days: ArchiveDay[]
  ): Promise<void> {
    const records = days
      .map((day) => this.recordOf(cell, day))
      .filter((record) => record.hasMeasurements());

    if (chunk.work === 'extension') {
      await this.weatherHistoryRepository.addMissingDays(records);
      return;
    }
    await this.weatherHistoryRepository.replaceDays(records);
  }

  private recordOf(cell: WeatherCell, day: ArchiveDay): DailyWeatherRecord {
    return DailyWeatherRecord.capture({
      cell: cell.cell,
      date: day.date,
      coordinates: cell.coordinates,
      measurements: {
        temperature: day.temperature,
        ...(day.precipitationTotal !== undefined
          ? { precipitationTotal: day.precipitationTotal }
          : {}),
        ...(day.humidHours !== undefined ? { humidHours: day.humidHours } : {}),
        ...(day.agronomy !== undefined ? { agronomy: day.agronomy } : {})
      },
      timezone: day.timezone,
      source: 'archive',
      clock: () => this.clock()
    });
  }

  private logSummary({ horizon, cells }: BackfillRun): void {
    const pending = (work: ArchiveWork): number =>
      cells.filter((cell) => cell.needs(work, horizon)).length;
    const newDays = pending('newDays');

    this.logger.info('Weather backfill run ended', {
      callsSpent: roundToTenths(this.archiveSpendingGate.spentInRun()),
      callsLeftToday: roundToTenths(this.archiveSpendingGate.remainingToday()),
      cellsPendingNewDays: newDays,
      cellsPendingFirstYear: pending('firstYear'),
      cellsPendingRecapture: pending('recapture'),
      cellsPendingExtension: pending('extension')
    });
    if (newDays > 0) {
      this.logger.warn(
        'Weather backfill run ended with new days still pending',
        undefined,
        { cells: newDays }
      );
    }
  }
}
