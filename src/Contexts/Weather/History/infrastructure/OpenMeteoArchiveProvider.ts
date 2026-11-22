import type { Coordinates } from '../../../shared/domain/spatial/index.js';
import type { AppLogger } from '../../../shared/plugins/index.js';
import { WeatherProviderUnavailableError } from '../../shared/domain/index.js';
import type {
  ArchiveDay,
  ArchiveRequest,
  WeatherArchiveProvider
} from '../domain/index.js';
import {
  ARCHIVE_DAILY_IDENTIFIERS,
  ARCHIVE_HOURLY_IDENTIFIERS,
  mapOpenMeteoArchive,
  type OpenMeteoArchivePayload
} from '../mappers/openMeteoArchiveMapper.js';

type OpenMeteoArchiveProviderDeps = {
  archiveUrl: string;
  timeoutMs: number;
  logger: AppLogger;
  fetch?: typeof fetch;
};

const isTimeout = (error: unknown): boolean =>
  error instanceof Error &&
  (error.name === 'TimeoutError' || error.name === 'AbortError');

export class OpenMeteoArchiveProvider implements WeatherArchiveProvider {
  private readonly archiveUrl: string;
  private readonly timeoutMs: number;
  private readonly logger: AppLogger;
  private readonly fetchFn: typeof fetch;

  constructor({
    archiveUrl,
    timeoutMs,
    logger,
    fetch = globalThis.fetch
  }: OpenMeteoArchiveProviderDeps) {
    this.archiveUrl = archiveUrl;
    this.timeoutMs = timeoutMs;
    this.logger = logger;
    this.fetchFn = fetch;
  }

  async fetchArchive({
    coordinates,
    from,
    to
  }: ArchiveRequest): Promise<ArchiveDay[]> {
    const response = await this.requestArchive(coordinates, from, to);

    if (!response.ok) {
      throw this.unavailable(`status ${response.status}`);
    }

    const payload = (await response.json().catch(() => undefined)) as
      OpenMeteoArchivePayload | undefined;

    if (payload === undefined) {
      throw this.unavailable('unreadable response body');
    }

    return mapOpenMeteoArchive(payload);
  }

  private async requestArchive(
    coordinates: Coordinates,
    from: string,
    to: string
  ): Promise<Response> {
    const { latitude, longitude } = coordinates.toPrimitives();
    this.logger.info(
      `Requesting weather archive from Open-Meteo for coordinates ${latitude}, ${longitude} from ${from} to ${to}`
    );
    const query = new URLSearchParams({
      latitude: String(latitude),
      longitude: String(longitude),
      start_date: from,
      end_date: to,
      daily: ARCHIVE_DAILY_IDENTIFIERS.join(','),
      hourly: ARCHIVE_HOURLY_IDENTIFIERS.join(','),
      temperature_unit: 'celsius',
      precipitation_unit: 'mm',
      timezone: 'auto'
    });

    try {
      return await this.fetchFn(`${this.archiveUrl}?${query.toString()}`, {
        signal: AbortSignal.timeout(this.timeoutMs)
      });
    } catch (error) {
      throw this.unavailable(isTimeout(error) ? 'timeout' : 'network error');
    }
  }

  private unavailable(detail: string): WeatherProviderUnavailableError {
    this.logger.error(`Open-Meteo archive request failed: ${detail}`);
    return new WeatherProviderUnavailableError();
  }
}
