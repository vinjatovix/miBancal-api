import type { Coordinates } from '../../../shared/domain/spatial/index.js';
import type { StoredAgronomicMeasurements } from '../../shared/domain/index.js';
import type { ArchiveMeasurements } from './ArchiveChunk.js';
import type { DailyTemperature } from './WeatherMeasurements.js';

export type ArchiveDay = {
  date: string;
  temperature: DailyTemperature;
  precipitationTotal?: number;
  humidHours?: number;
  agronomy?: StoredAgronomicMeasurements;
  timezone?: string;
};

export type ArchiveRequest = {
  coordinates: Coordinates;
  from: string;
  to: string;
  measurements: ArchiveMeasurements;
};

export interface WeatherArchiveProvider {
  fetchArchive(request: ArchiveRequest): Promise<ArchiveDay[]>;
  callCost(request: ArchiveRequest): number;
}
