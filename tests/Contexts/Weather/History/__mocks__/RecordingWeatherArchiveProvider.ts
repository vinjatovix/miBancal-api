import type {
  ArchiveDay,
  ArchiveMeasurements,
  ArchiveRequest,
  WeatherArchiveProvider
} from '../../../../../src/Contexts/Weather/History/domain/index.js';
import {
  ARCHIVE_BASE_HOURLY_IDENTIFIERS,
  ARCHIVE_DAILY_IDENTIFIERS,
  ARCHIVE_HOURLY_IDENTIFIERS
} from '../../../../../src/Contexts/Weather/History/mappers/openMeteoArchiveMapper.js';
import {
  addCivilDays,
  civilDaysInclusive
} from '../../../../../src/Contexts/Weather/shared/domain/index.js';
import { OPEN_METEO_BASE_DAILY_IDENTIFIERS } from '../../../../../src/Contexts/Weather/shared/infrastructure/openMeteo/openMeteoAgronomy.js';
import { openMeteoCallCost } from '../../../../../src/Contexts/Weather/shared/infrastructure/openMeteo/openMeteoCallCost.js';
import { AgronomicMeasurementsMother } from '../../shared/domain/AgronomicMeasurementsMother.js';

export type RecordedArchiveRequest = {
  from: string;
  to: string;
  measurements: ArchiveMeasurements;
  latitude: number;
  longitude: number;
  cost: number;
};

type Rejection = {
  matches: (request: RecordedArchiveRequest) => boolean;
  error: Error;
  remaining: number;
};

const VARIABLES: Readonly<Record<ArchiveMeasurements, number>> = {
  agronomic:
    ARCHIVE_DAILY_IDENTIFIERS.length + ARCHIVE_HOURLY_IDENTIFIERS.length,
  base:
    OPEN_METEO_BASE_DAILY_IDENTIFIERS.length +
    ARCHIVE_BASE_HOURLY_IDENTIFIERS.length
};

const TIMEZONE = 'Europe/Madrid';

const datesOf = (from: string, to: string): string[] =>
  Array.from({ length: civilDaysInclusive(from, to) }, (_, index) =>
    addCivilDays(from, index)
  );

export type RecordingWeatherArchiveProviderOptions = {
  agronomy?: boolean;
};

export class RecordingWeatherArchiveProvider implements WeatherArchiveProvider {
  readonly requests: RecordedArchiveRequest[] = [];
  private readonly rejections: Rejection[] = [];
  private readonly withAgronomy: boolean;

  constructor({
    agronomy = true
  }: RecordingWeatherArchiveProviderOptions = {}) {
    this.withAgronomy = agronomy;
  }

  callCost({ from, to, measurements }: ArchiveRequest): number {
    return openMeteoCallCost({
      days: civilDaysInclusive(from, to),
      variables: VARIABLES[measurements]
    });
  }

  fetchArchive(request: ArchiveRequest): Promise<ArchiveDay[]> {
    const recorded = this.recordedFrom(request);
    this.requests.push(recorded);

    const rejection = this.rejections.find(
      ({ matches, remaining }) => remaining > 0 && matches(recorded)
    );
    if (rejection !== undefined) {
      rejection.remaining -= 1;
      return Promise.reject(rejection.error);
    }

    return Promise.resolve(
      datesOf(request.from, request.to).map((date) =>
        this.dayFor(date, request.measurements)
      )
    );
  }

  rejectWhen(
    matches: (request: RecordedArchiveRequest) => boolean,
    error: Error,
    times = Number.POSITIVE_INFINITY
  ): void {
    this.rejections.push({ matches, error, remaining: times });
  }

  totalCost(): number {
    return this.requests.reduce((sum, { cost }) => sum + cost, 0);
  }

  private recordedFrom(request: ArchiveRequest): RecordedArchiveRequest {
    const { latitude, longitude } = request.coordinates.toPrimitives();
    return {
      from: request.from,
      to: request.to,
      measurements: request.measurements,
      latitude,
      longitude,
      cost: this.callCost(request)
    };
  }

  private dayFor(date: string, measurements: ArchiveMeasurements): ArchiveDay {
    return {
      date,
      temperature: { min: 5, max: 15, mean: 10 },
      precipitationTotal: 1,
      humidHours: 4,
      timezone: TIMEZONE,
      ...(measurements === 'agronomic' && this.withAgronomy
        ? { agronomy: AgronomicMeasurementsMother.stored() }
        : {})
    };
  }
}
