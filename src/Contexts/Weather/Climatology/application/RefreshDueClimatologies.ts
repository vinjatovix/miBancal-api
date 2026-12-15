import type { AppLogger } from '../../../shared/plugins/index.js';
import {
  ArchiveHorizon,
  type WeatherCell,
  type WeatherCellRepository,
  type WeatherHistoryRepository
} from '../../History/domain/index.js';
import {
  CellClimatology,
  type CellClimatologyRepository
} from '../domain/index.js';

export type RefreshDueClimatologiesDependencies = {
  weatherCellRepository: WeatherCellRepository;
  weatherHistoryRepository: WeatherHistoryRepository;
  cellClimatologyRepository: CellClimatologyRepository;
  clock: () => Date;
  logger: AppLogger;
};

export class RefreshDueClimatologies {
  private readonly weatherCellRepository: WeatherCellRepository;
  private readonly weatherHistoryRepository: WeatherHistoryRepository;
  private readonly cellClimatologyRepository: CellClimatologyRepository;
  private readonly clock: () => Date;
  private readonly logger: AppLogger;

  constructor({
    weatherCellRepository,
    weatherHistoryRepository,
    cellClimatologyRepository,
    clock,
    logger
  }: RefreshDueClimatologiesDependencies) {
    this.weatherCellRepository = weatherCellRepository;
    this.weatherHistoryRepository = weatherHistoryRepository;
    this.cellClimatologyRepository = cellClimatologyRepository;
    this.clock = clock;
    this.logger = logger;
  }

  async execute(): Promise<void> {
    const now = this.clock();
    const horizon = ArchiveHorizon.at(now);
    const [cells, computedAtByCell] = await Promise.all([
      this.weatherCellRepository.findAll(),
      this.cellClimatologyRepository.findComputedAtByCell()
    ]);

    const due = cells.filter((cell) =>
      this.isDue(cell, horizon, computedAtByCell.get(cell.cell), now)
    );
    for (const cell of due) {
      await this.refresh(cell.cell, horizon, now);
    }
  }

  private isDue(
    cell: WeatherCell,
    horizon: ArchiveHorizon,
    computedAt: Date | undefined,
    now: Date
  ): boolean {
    return (
      cell.hasFiveYearHistory(horizon) &&
      (computedAt === undefined ||
        CellClimatology.isDueForRefresh(computedAt, now))
    );
  }

  private async refresh(
    cell: string,
    horizon: ArchiveHorizon,
    now: Date
  ): Promise<void> {
    const period = {
      from: horizon.fiveYearStart,
      to: horizon.latestFinalized
    };
    const samples = await this.weatherHistoryRepository.findDailyTemperatures(
      cell,
      period.from,
      period.to
    );
    const climatology = CellClimatology.compute({
      cell,
      period,
      samples,
      computedAt: now
    });

    if (climatology === undefined) {
      this.logger.warn(
        'Weather climatology not computed: a calendar day has no samples',
        undefined,
        { cell }
      );
      return;
    }

    await this.cellClimatologyRepository.save(climatology);
    this.logger.info('Weather climatology computed', {
      cell,
      from: period.from,
      to: period.to
    });
  }
}
