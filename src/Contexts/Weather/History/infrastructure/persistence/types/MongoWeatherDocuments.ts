import type { StoredAgronomicMeasurements } from '../../../../shared/domain/index.js';
import type {
  ArchiveWork,
  DailyTemperature,
  DailyWeatherSource
} from '../../../domain/index.js';

export type MongoDailyWeatherDocument = {
  _id: string;
  cell: string;
  coordinates: { latitude: number; longitude: number };
  date: string;
  temperature: DailyTemperature;
  precipitationTotal?: number;
  humidHours?: number;
  agronomy?: StoredAgronomicMeasurements;
  timezone?: string;
  source: DailyWeatherSource;
  capturedAt: Date;
};

export type MongoWeatherCellDocument = {
  _id: string;
  coordinates: { latitude: number; longitude: number };
  firstRequestedAt: Date;
  lastRequestedAt: Date;
  coveredFrom?: string;
  coveredTo?: string;
  lastBackfillAt?: Date;
  measurementSet?: number;
  extendedFrom?: string;
  recapturedFrom?: string;
  recapturedTo?: string;
};

export type MongoArchiveSpendingDocument = {
  _id: string;
  at: Date;
  cost: number;
  cell: string;
  work: ArchiveWork;
};
