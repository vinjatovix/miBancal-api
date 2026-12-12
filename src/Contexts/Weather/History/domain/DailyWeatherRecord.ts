import type { CoordinatesPrimitives } from '../../../shared/domain/spatial/index.js';
import {
  toStoredAgronomicMeasurements,
  type RawAgronomicMeasurements,
  type StoredAgronomicMeasurements
} from '../../shared/domain/index.js';
import type {
  DailyTemperature,
  DailyWeatherSource
} from './WeatherMeasurements.js';

type RawTemperature = {
  min?: number | null;
  max?: number | null;
  mean?: number | null;
};

export type RawMeasurements = {
  temperature?: RawTemperature;
  precipitationTotal?: number | null;
  humidHours?: number | null;
  agronomy?: RawAgronomicMeasurements;
};

export type DailyWeatherRecordPrimitives = {
  cell: string;
  coordinates: CoordinatesPrimitives;
  date: string;
  temperature: DailyTemperature;
  precipitationTotal?: number;
  humidHours?: number;
  agronomy?: StoredAgronomicMeasurements;
  timezone?: string;
  source: DailyWeatherSource;
  capturedAt: Date;
};

export type CaptureInput = {
  cell: string;
  date: string;
  coordinates: CoordinatesPrimitives;
  measurements: RawMeasurements;
  timezone?: string | undefined;
  source: DailyWeatherSource;
  clock: () => Date;
};

const finite = (value: number | null | undefined): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined;

const assign = (
  target: DailyTemperature,
  key: keyof DailyTemperature,
  value: number | null | undefined
): void => {
  const clean = finite(value);
  if (clean !== undefined) {
    target[key] = clean;
  }
};

const cleanTemperature = (
  raw: RawTemperature | undefined
): DailyTemperature => {
  const temperature: DailyTemperature = {};
  assign(temperature, 'min', raw?.min);
  assign(temperature, 'max', raw?.max);
  assign(temperature, 'mean', raw?.mean);
  return temperature;
};

const hourCount = (value: number | null | undefined): number | undefined =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0
    ? value
    : undefined;

const cleanTimezone = (timezone: string | undefined): string | undefined =>
  timezone !== undefined && timezone.length > 0 ? timezone : undefined;

export class DailyWeatherRecord {
  readonly cell: string;
  readonly coordinates: CoordinatesPrimitives;
  readonly date: string;
  readonly temperature: DailyTemperature;
  readonly precipitationTotal: number | undefined;
  readonly humidHours: number | undefined;
  readonly agronomy: StoredAgronomicMeasurements | undefined;
  readonly timezone: string | undefined;
  readonly source: DailyWeatherSource;
  readonly capturedAt: Date;

  private constructor(primitives: DailyWeatherRecordPrimitives) {
    this.cell = primitives.cell;
    this.coordinates = primitives.coordinates;
    this.date = primitives.date;
    this.temperature = primitives.temperature;
    this.precipitationTotal = primitives.precipitationTotal;
    this.humidHours = primitives.humidHours;
    this.agronomy = primitives.agronomy;
    this.timezone = primitives.timezone;
    this.source = primitives.source;
    this.capturedAt = primitives.capturedAt;
  }

  static capture({
    cell,
    date,
    coordinates,
    measurements,
    timezone,
    source,
    clock
  }: CaptureInput): DailyWeatherRecord {
    const primitives: DailyWeatherRecordPrimitives = {
      cell,
      coordinates,
      date,
      temperature: cleanTemperature(measurements.temperature),
      source,
      capturedAt: clock()
    };
    const precipitationTotal = finite(measurements.precipitationTotal);
    const humidHours = hourCount(measurements.humidHours);
    const agronomy = toStoredAgronomicMeasurements(measurements.agronomy);
    const cleanZone = cleanTimezone(timezone);

    return new DailyWeatherRecord({
      ...primitives,
      ...(precipitationTotal !== undefined ? { precipitationTotal } : {}),
      ...(humidHours !== undefined ? { humidHours } : {}),
      ...(agronomy !== undefined ? { agronomy } : {}),
      ...(cleanZone !== undefined ? { timezone: cleanZone } : {})
    });
  }

  static fromPrimitives(
    primitives: DailyWeatherRecordPrimitives
  ): DailyWeatherRecord {
    return new DailyWeatherRecord(primitives);
  }

  get id(): string {
    return `${this.cell}:${this.date}`;
  }

  hasMeasurements(): boolean {
    return (
      Object.keys(this.temperature).length > 0 ||
      this.precipitationTotal !== undefined ||
      this.humidHours !== undefined ||
      this.agronomy !== undefined
    );
  }

  toPrimitives(): DailyWeatherRecordPrimitives {
    return {
      cell: this.cell,
      coordinates: this.coordinates,
      date: this.date,
      temperature: this.temperature,
      source: this.source,
      capturedAt: this.capturedAt,
      ...(this.precipitationTotal !== undefined
        ? { precipitationTotal: this.precipitationTotal }
        : {}),
      ...(this.humidHours !== undefined ? { humidHours: this.humidHours } : {}),
      ...(this.agronomy !== undefined ? { agronomy: this.agronomy } : {}),
      ...(this.timezone !== undefined ? { timezone: this.timezone } : {})
    };
  }
}
