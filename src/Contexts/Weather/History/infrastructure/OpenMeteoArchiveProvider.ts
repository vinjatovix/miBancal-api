import type { AppLogger } from '../../../shared/plugins/index.js';
import {
  civilDaysInclusive,
  WeatherProviderRateLimitedError,
  WeatherProviderUnavailableError
} from '../../shared/domain/index.js';
import { OPEN_METEO_BASE_DAILY_IDENTIFIERS } from '../../shared/infrastructure/openMeteo/openMeteoAgronomy.js';
import { openMeteoCallCost } from '../../shared/infrastructure/openMeteo/openMeteoCallCost.js';
import { toOpenMeteoQuery } from '../../shared/infrastructure/openMeteo/openMeteoQuery.js';
import type {
  ArchiveDay,
  ArchiveMeasurements,
  ArchiveRequest,
  WeatherArchiveProvider
} from '../domain/index.js';
import {
  ARCHIVE_BASE_HOURLY_IDENTIFIERS,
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

type ScopeIdentifiers = {
  daily: ReadonlyArray<string>;
  hourly: ReadonlyArray<string>;
};

const SCOPE_IDENTIFIERS: Readonly<
  Record<ArchiveMeasurements, ScopeIdentifiers>
> = {
  agronomic: {
    daily: ARCHIVE_DAILY_IDENTIFIERS,
    hourly: ARCHIVE_HOURLY_IDENTIFIERS
  },
  base: {
    daily: OPEN_METEO_BASE_DAILY_IDENTIFIERS,
    hourly: ARCHIVE_BASE_HOURLY_IDENTIFIERS
  }
};

const HTTP_TOO_MANY_REQUESTS = 429;

const variableQuery = ({
  daily,
  hourly
}: ScopeIdentifiers): Record<string, string> => ({
  daily: daily.join(','),
  ...(hourly.length > 0 ? { hourly: hourly.join(',') } : {})
});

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

  async fetchArchive(request: ArchiveRequest): Promise<ArchiveDay[]> {
    const response = await this.requestArchive(request);

    if (response.status === HTTP_TOO_MANY_REQUESTS) {
      this.logger.error('Open-Meteo archive request rejected: rate limited');
      throw new WeatherProviderRateLimitedError();
    }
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

  callCost({ from, to, measurements }: ArchiveRequest): number {
    const { daily, hourly } = SCOPE_IDENTIFIERS[measurements];
    return openMeteoCallCost({
      days: civilDaysInclusive(from, to),
      variables: daily.length + hourly.length
    });
  }

  private async requestArchive({
    coordinates,
    from,
    to,
    measurements
  }: ArchiveRequest): Promise<Response> {
    const { latitude, longitude } = coordinates.toPrimitives();
    this.logger.info(
      `Requesting weather archive from Open-Meteo for coordinates ${latitude}, ${longitude} from ${from} to ${to} (${measurements} measurements)`
    );
    const query = new URLSearchParams(
      toOpenMeteoQuery({
        latitude: String(latitude),
        longitude: String(longitude),
        startDate: from,
        endDate: to,
        ...variableQuery(SCOPE_IDENTIFIERS[measurements]),
        temperatureUnit: 'celsius',
        precipitationUnit: 'mm',
        timezone: 'auto'
      })
    );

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
