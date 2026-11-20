import type { CoordinatesPrimitives } from '../../../shared/domain/spatial/index.js';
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
};

export type DailyWeatherRecordPrimitives = {
  cell: string;
  coordinates: CoordinatesPrimitives;
  date: string;
  temperature: DailyTemperature;
  precipitationTotal?: number;
  source: DailyWeatherSource;
  capturedAt: Date;
};

export type CaptureInput = {
  cell: string;
  date: string;
  coordinates: CoordinatesPrimitives;
  measurements: RawMeasurements;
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

export class DailyWeatherRecord {
  private constructor(
    readonly cell: string,
    readonly coordinates: CoordinatesPrimitives,
    readonly date: string,
    readonly temperature: DailyTemperature,
    readonly precipitationTotal: number | undefined,
    readonly source: DailyWeatherSource,
    readonly capturedAt: Date
  ) {}

  static capture({
    cell,
    date,
    coordinates,
    measurements,
    source,
    clock
  }: CaptureInput): DailyWeatherRecord {
    return new DailyWeatherRecord(
      cell,
      coordinates,
      date,
      cleanTemperature(measurements.temperature),
      finite(measurements.precipitationTotal),
      source,
      clock()
    );
  }

  static fromPrimitives(
    primitives: DailyWeatherRecordPrimitives
  ): DailyWeatherRecord {
    return new DailyWeatherRecord(
      primitives.cell,
      primitives.coordinates,
      primitives.date,
      primitives.temperature,
      primitives.precipitationTotal,
      primitives.source,
      primitives.capturedAt
    );
  }

  get id(): string {
    return `${this.cell}:${this.date}`;
  }

  hasMeasurements(): boolean {
    return (
      Object.keys(this.temperature).length > 0 ||
      this.precipitationTotal !== undefined
    );
  }

  toPrimitives(): DailyWeatherRecordPrimitives {
    const primitives: DailyWeatherRecordPrimitives = {
      cell: this.cell,
      coordinates: this.coordinates,
      date: this.date,
      temperature: this.temperature,
      source: this.source,
      capturedAt: this.capturedAt
    };
    if (this.precipitationTotal !== undefined) {
      primitives.precipitationTotal = this.precipitationTotal;
    }
    return primitives;
  }
}
