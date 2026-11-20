import { DailyWeatherRecord } from '../domain/index.js';
import type { MongoDailyWeatherDocument } from '../infrastructure/persistence/types/MongoWeatherDocuments.js';

export const toDailyWeatherDocument = (
  record: DailyWeatherRecord
): MongoDailyWeatherDocument => {
  const primitives = record.toPrimitives();
  const document: MongoDailyWeatherDocument = {
    _id: record.id,
    cell: primitives.cell,
    coordinates: primitives.coordinates,
    date: primitives.date,
    temperature: primitives.temperature,
    source: primitives.source,
    capturedAt: primitives.capturedAt
  };
  if (primitives.precipitationTotal !== undefined) {
    document.precipitationTotal = primitives.precipitationTotal;
  }
  return document;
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
    source: document.source,
    capturedAt: document.capturedAt
  });
