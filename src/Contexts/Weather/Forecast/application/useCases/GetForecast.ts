import { coalesce } from '../../../../shared/application/cache/index.js';
import type { CacheRepository } from '../../../../shared/application/cache/index.js';
import {
  Coordinates,
  GeographicCell
} from '../../../../shared/domain/spatial/index.js';
import type { AppLogger } from '../../../../shared/plugins/index.js';
import type { RegisterRequestedCell } from '../../../History/application/useCases/RegisterRequestedCell.js';
import {
  CoordinatesRequiredError,
  EMPTY_WEATHER_VARIABLE_SELECTION,
  ForecastHorizon,
  moonCalendar,
  OPEN_METEO_FORECAST_MAX_DAYS,
  WeatherProviderUnavailableError,
  type LunarEphemeris,
  type MoonCalendar,
  type WeatherVariableSelection
} from '../../../shared/domain/index.js';
import type { ForecastProvider } from '../../domain/index.js';
import { FORECAST_SOURCE, type WeatherForecast } from '../../domain/index.js';

export type GetForecastInput = {
  latitude?: number | undefined;
  longitude?: number | undefined;
  days?: number | undefined;
  variables?: WeatherVariableSelection | undefined;
};

export type ForecastView = WeatherForecast & {
  variables: WeatherVariableSelection;
  moonByDate: MoonCalendar;
};

export type GetForecastDependencies = {
  forecastProvider: ForecastProvider;
  cacheRepository: CacheRepository;
  registerRequestedCell: RegisterRequestedCell;
  weatherForecastTtlSeconds: number;
  weatherForecastStaleGraceSeconds: number;
  weatherGeohashPrecision: number;
  lunarEphemeris: LunarEphemeris;
  logger: AppLogger;
};

const forecastCacheKey = (cell: string): string =>
  `weather:forecast:v2:${cell}`;

export class GetForecast {
  private readonly forecastProvider: ForecastProvider;
  private readonly cacheRepository: CacheRepository;
  private readonly registerRequestedCell: RegisterRequestedCell;
  private readonly ttlSeconds: number;
  private readonly graceSeconds: number;
  private readonly precision: number;
  private readonly lunarEphemeris: LunarEphemeris;
  private readonly logger: AppLogger;

  constructor({
    forecastProvider,
    cacheRepository,
    registerRequestedCell,
    weatherForecastTtlSeconds,
    weatherForecastStaleGraceSeconds,
    weatherGeohashPrecision,
    lunarEphemeris,
    logger
  }: GetForecastDependencies) {
    this.forecastProvider = forecastProvider;
    this.cacheRepository = cacheRepository;
    this.registerRequestedCell = registerRequestedCell;
    this.ttlSeconds = weatherForecastTtlSeconds;
    this.graceSeconds = weatherForecastStaleGraceSeconds;
    this.precision = weatherGeohashPrecision;
    this.lunarEphemeris = lunarEphemeris;
    this.logger = logger;
  }

  async execute(input: GetForecastInput): Promise<ForecastView> {
    if (input.latitude === undefined || input.longitude === undefined) {
      throw new CoordinatesRequiredError();
    }

    const coordinates = Coordinates.fromPrimitives({
      latitude: input.latitude,
      longitude: input.longitude
    });
    const horizon = ForecastHorizon.create(input.days);
    const variables = input.variables ?? EMPTY_WEATHER_VARIABLE_SELECTION;
    const cell = GeographicCell.fromCoordinates(coordinates, this.precision);
    const forecast = await this.resolveForecast(cell);

    await this.register(cell);

    return this.present(forecast, horizon, variables);
  }

  private async resolveForecast(
    cell: GeographicCell
  ): Promise<WeatherForecast> {
    const key = forecastCacheKey(cell.value);
    const cached = await this.cacheRepository.get<WeatherForecast>(key);

    if (cached !== null && !this.isExpired(cached)) {
      this.logger.info(`Weather forecast cache hit for cell ${cell.value}`);
      return cached;
    }

    return this.refreshOrFallback(cell, key, cached);
  }

  private present(
    forecast: WeatherForecast,
    horizon: ForecastHorizon,
    variables: WeatherVariableSelection
  ): ForecastView {
    const days = forecast.days.slice(0, horizon.days);

    return {
      ...forecast,
      days,
      variables,
      moonByDate: moonCalendar(
        this.lunarEphemeris,
        variables,
        forecast.coordinates,
        days.map(({ date }) => ({ date, timezone: forecast.timezone }))
      )
    };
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
        this.logger.warn(
          `Serving stale weather forecast for cell ${cell.value}`
        );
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
      days: OPEN_METEO_FORECAST_MAX_DAYS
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
      days: provider.days
    };

    await this.cacheRepository.set(
      key,
      forecast,
      this.ttlSeconds + this.graceSeconds
    );
    this.logger.info(`Weather forecast fetched for cell ${cell.value}`);

    return forecast;
  }

  private async register(cell: GeographicCell): Promise<void> {
    try {
      await this.registerRequestedCell.execute({
        cell: cell.value,
        coordinates: cell.coordinates.toPrimitives()
      });
    } catch {
      this.logger.warn(`Could not register weather cell ${cell.value}`);
    }
  }
}
