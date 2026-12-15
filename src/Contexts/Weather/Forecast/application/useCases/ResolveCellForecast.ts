import { coalesce } from '../../../../shared/application/cache/index.js';
import type { CacheRepository } from '../../../../shared/application/cache/index.js';
import type { GeographicCell } from '../../../../shared/domain/spatial/index.js';
import type { AppLogger } from '../../../../shared/plugins/index.js';
import type { RegisterRequestedCell } from '../../../History/application/useCases/RegisterRequestedCell.js';
import {
  OPEN_METEO_FORECAST_MAX_DAYS,
  WeatherProviderUnavailableError
} from '../../../shared/domain/index.js';
import {
  FORECAST_RECENT_PAST_DAYS,
  FORECAST_SOURCE,
  type ForecastProvider,
  type WeatherForecast
} from '../../domain/index.js';

export type ResolveCellForecastDependencies = {
  forecastProvider: ForecastProvider;
  cacheRepository: CacheRepository;
  registerRequestedCell: RegisterRequestedCell;
  weatherForecastTtlSeconds: number;
  weatherForecastStaleGraceSeconds: number;
  logger: AppLogger;
};

const forecastCacheKey = (cell: string): string =>
  `weather:forecast:v5:${cell}`;

export class ResolveCellForecast {
  private readonly forecastProvider: ForecastProvider;
  private readonly cacheRepository: CacheRepository;
  private readonly registerRequestedCell: RegisterRequestedCell;
  private readonly ttlSeconds: number;
  private readonly graceSeconds: number;
  private readonly logger: AppLogger;

  constructor({
    forecastProvider,
    cacheRepository,
    registerRequestedCell,
    weatherForecastTtlSeconds,
    weatherForecastStaleGraceSeconds,
    logger
  }: ResolveCellForecastDependencies) {
    this.forecastProvider = forecastProvider;
    this.cacheRepository = cacheRepository;
    this.registerRequestedCell = registerRequestedCell;
    this.ttlSeconds = weatherForecastTtlSeconds;
    this.graceSeconds = weatherForecastStaleGraceSeconds;
    this.logger = logger;
  }

  async execute(cell: GeographicCell): Promise<WeatherForecast> {
    const forecast = await this.resolveForecast(cell);

    await this.register(cell);

    return forecast;
  }

  private async resolveForecast(
    cell: GeographicCell
  ): Promise<WeatherForecast> {
    const key = forecastCacheKey(cell.value);
    const cached = await this.cacheRepository.get<WeatherForecast>(key);

    if (cached !== null && !this.isExpired(cached)) {
      this.logger.debug('Weather forecast cache hit', { cell: cell.value });
      return cached;
    }

    return this.refreshOrFallback(cell, key, cached);
  }

  private isExpired(forecast: WeatherForecast): boolean {
    return Date.now() >= Date.parse(forecast.expiresAt);
  }

  private async refreshOrFallback(
    cell: GeographicCell,
    key: string,
    cached: WeatherForecast | null
  ): Promise<WeatherForecast> {
    try {
      return await coalesce(key, () => this.loadAndStore(cell, key));
    } catch (error) {
      if (error instanceof WeatherProviderUnavailableError && cached !== null) {
        this.logger.warn('Serving stale weather forecast', undefined, {
          cell: cell.value
        });
        return { ...cached, stale: true };
      }
      throw error;
    }
  }

  private async loadAndStore(
    cell: GeographicCell,
    key: string
  ): Promise<WeatherForecast> {
    const provider = await this.forecastProvider.fetchForecast({
      coordinates: cell.coordinates,
      days: OPEN_METEO_FORECAST_MAX_DAYS,
      pastDays: FORECAST_RECENT_PAST_DAYS
    });
    const now = Date.now();
    const forecast: WeatherForecast = {
      cell: cell.value,
      coordinates: cell.coordinates.toPrimitives(),
      source: FORECAST_SOURCE,
      generatedAt: new Date(now).toISOString(),
      expiresAt: new Date(now + this.ttlSeconds * 1000).toISOString(),
      stale: false,
      ...(provider.timezone !== undefined
        ? { timezone: provider.timezone }
        : {}),
      recentDays: provider.recentDays,
      days: provider.days
    };

    await this.cacheRepository.set(
      key,
      forecast,
      this.ttlSeconds + this.graceSeconds
    );
    this.logger.info('Weather forecast fetched', { cell: cell.value });

    return forecast;
  }

  private async register(cell: GeographicCell): Promise<void> {
    try {
      await this.registerRequestedCell.execute({
        cell: cell.value,
        coordinates: cell.coordinates.toPrimitives()
      });
    } catch (error) {
      this.logger.warn('Could not register weather cell', error, {
        cell: cell.value
      });
    }
  }
}
