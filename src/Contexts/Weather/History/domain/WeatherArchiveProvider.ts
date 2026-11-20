import type { Coordinates } from '../../../shared/domain/spatial/index.js';
import type { DailyTemperature } from './WeatherMeasurements.js';

export type ArchiveDay = {
  date: string;
  temperature: DailyTemperature;
  precipitationTotal?: number;
};

export type ArchiveRequest = {
  coordinates: Coordinates;
  from: string;
  to: string;
};

export interface WeatherArchiveProvider {
  fetchArchive(request: ArchiveRequest): Promise<ArchiveDay[]>;
}
