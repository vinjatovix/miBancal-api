import { DailyWeatherRecord } from '../domain/index.js';
import type { MongoDailyWeatherDocument } from '../infrastructure/persistence/types/MongoWeatherDocuments.js';

export const toDailyWeatherDocument = (
  record: DailyWeatherRecord
): MongoDailyWeatherDocument => {
  const primitives = record.toPrimitives();
  return {
    _id: record.id,
    cell: primitives.cell,
    coordinates: primitives.coordinates,
    date: primitives.date,
    temperature: primitives.temperature,
    ...(primitives.precipitationTotal !== undefined
      ? { precipitationTotal: primitives.precipitationTotal }
      : {}),
    ...(primitives.humidHours !== undefined
      ? { humidHours: primitives.humidHours }
      : {}),
    ...(primitives.agronomy !== undefined
      ? { agronomy: primitives.agronomy }
      : {}),
    ...(primitives.timezone !== undefined
      ? { timezone: primitives.timezone }
      : {}),
    source: primitives.source,
    capturedAt: primitives.capturedAt
  };
};

export const fromDailyWeatherDocument = (
  document: MongoDailyWeatherDocument
): DailyWeatherRecord =>
  DailyWeatherRecord.fromPrimitives({
    cell: document.cell,
    coordinates: document.coordinates,
    date: document.date,
    temperature: document.temperature,
    ...(document.precipitationTotal !== undefined
      ? { precipitationTotal: document.precipitationTotal }
      : {}),
    ...(document.humidHours !== undefined
      ? { humidHours: document.humidHours }
      : {}),
    ...(document.agronomy !== undefined ? { agronomy: document.agronomy } : {}),
    ...(document.timezone !== undefined ? { timezone: document.timezone } : {}),
    source: document.source,
    capturedAt: document.capturedAt
  });
