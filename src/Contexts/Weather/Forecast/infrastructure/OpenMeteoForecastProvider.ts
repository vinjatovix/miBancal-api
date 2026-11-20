import type { Coordinates } from '../../../shared/domain/spatial/index.js';
import type { AppLogger } from '../../../shared/plugins/index.js';
import { WeatherProviderUnavailableError } from '../../shared/domain/index.js';
import type {
  ForecastProvider,
  ForecastRequest,
  ProviderForecast
} from '../domain/index.js';
import {
  mapOpenMeteoForecast,
  type OpenMeteoForecastPayload
} from '../mappers/openMeteoForecastMapper.js';

const DAILY_VARIABLES =
  'temperature_2m_max,temperature_2m_min,temperature_2m_mean,precipitation_sum';

type OpenMeteoForecastProviderDeps = {
  forecastUrl: string;
  timeoutMs: number;
  logger: AppLogger;
  fetch?: typeof fetch;
};

const isTimeout = (error: unknown): boolean =>
  error instanceof Error &&
  (error.name === 'TimeoutError' || error.name === 'AbortError');

export class OpenMeteoForecastProvider implements ForecastProvider {
  private readonly forecastUrl: string;
  private readonly timeoutMs: number;
  private readonly logger: AppLogger;
  private readonly fetchFn: typeof fetch;

  constructor({
    forecastUrl,
    timeoutMs,
    logger,
    fetch = globalThis.fetch
  }: OpenMeteoForecastProviderDeps) {
    this.forecastUrl = forecastUrl;
    this.timeoutMs = timeoutMs;
    this.logger = logger;
    this.fetchFn = fetch;
  }

  async fetchForecast({
    coordinates,
    days
  }: ForecastRequest): Promise<ProviderForecast> {
    const response = await this.requestForecast(coordinates, days);

    if (!response.ok) {
      throw this.unavailable(`status ${response.status}`);
    }

    const payload = (await response.json().catch(() => undefined)) as
      OpenMeteoForecastPayload | undefined;

    if (payload === undefined) {
      throw this.unavailable('unreadable response body');
    }

    return mapOpenMeteoForecast(payload, coordinates.toPrimitives());
  }

  private async requestForecast(
    coordinates: Coordinates,
    days: number
  ): Promise<Response> {
    const { latitude, longitude } = coordinates.toPrimitives();
    this.logger.info(
      `Requesting weather forecast from Open-Meteo for coordinates ${latitude}, ${longitude}`
    );
    const query = new URLSearchParams({
      latitude: String(latitude),
      longitude: String(longitude),
      daily: DAILY_VARIABLES,
      temperature_unit: 'celsius',
      precipitation_unit: 'mm',
      timezone: 'auto',
      forecast_days: String(days)
    });

    try {
      return await this.fetchFn(`${this.forecastUrl}?${query.toString()}`, {
        signal: AbortSignal.timeout(this.timeoutMs)
      });
    } catch (error) {
      throw this.unavailable(isTimeout(error) ? 'timeout' : 'network error');
    }
  }

  private unavailable(detail: string): WeatherProviderUnavailableError {
    this.logger.error(`Open-Meteo forecast request failed: ${detail}`);
    return new WeatherProviderUnavailableError();
  }
}
