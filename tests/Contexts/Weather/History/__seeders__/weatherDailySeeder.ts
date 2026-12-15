import type { MongoDailyWeatherDocument } from '../../../../../src/Contexts/Weather/History/infrastructure/persistence/types/MongoWeatherDocuments.js';
import type { StoredAgronomicMeasurements } from '../../../../../src/Contexts/Weather/shared/domain/index.js';

const MS_PER_DAY = 86_400_000;

export type WeatherDailySeed = {
  cell: string;
  coordinates: { latitude: number; longitude: number };
  from: string;
  to: string;
  agronomy?: StoredAgronomicMeasurements;
  timezone?: string;
};

const civilDays = (from: string, to: string): string[] => {
  const days: string[] = [];
  const end = Date.parse(`${to}T00:00:00.000Z`);
  for (
    let cursor = Date.parse(`${from}T00:00:00.000Z`);
    cursor <= end;
    cursor += MS_PER_DAY
  ) {
    days.push(new Date(cursor).toISOString().slice(0, 10));
  }
  return days;
};

export const buildWeatherDailyDocuments = ({
  cell,
  coordinates,
  from,
  to,
  agronomy,
  timezone
}: WeatherDailySeed): MongoDailyWeatherDocument[] =>
  civilDays(from, to).map((date) => ({
    _id: `${cell}:${date}`,
    cell,
    date,
    coordinates,
    temperature: { min: 8, max: 18, mean: 13 },
    precipitationTotal: 1.2,
    ...(agronomy !== undefined ? { agronomy } : {}),
    ...(timezone !== undefined ? { timezone } : {}),
    source: 'archive',
    capturedAt: new Date()
  }));
