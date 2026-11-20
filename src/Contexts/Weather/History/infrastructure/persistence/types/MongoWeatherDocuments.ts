import type {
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
};
