import env from 'env-var';

import type { ArchiveBudgetLimits } from '../../../Contexts/Weather/History/domain/index.js';
import { createError } from '../../../shared/errors/index.js';
import { loadEnvFile } from '../../../shared/infrastructure/config/loadEnvFile.js';

const MAX_ARCHIVE_CHUNK_DAYS = 366;
// Node fires any setTimeout longer than this after 1 ms instead.
const MAX_TIMER_DELAY_MS = 2_147_483_647;

const invalidConfiguration = (detail: string): Error =>
  createError.internal(`Invalid weather worker configuration: ${detail}`);

const archiveChunkDays = (): number => {
  const days = env
    .get('WEATHER_ARCHIVE_CHUNK_DAYS')
    .default('90')
    .asIntPositive();
  if (days < 1 || days > MAX_ARCHIVE_CHUNK_DAYS) {
    throw invalidConfiguration(
      `WEATHER_ARCHIVE_CHUNK_DAYS must be an integer from 1 to ${MAX_ARCHIVE_CHUNK_DAYS}`
    );
  }
  return days;
};

const positiveBudget = (key: string, fallback: string): number => {
  const limit = env.get(key).default(fallback).asFloatPositive();
  if (limit <= 0) {
    throw invalidConfiguration(`${key} must be a positive number`);
  }
  return limit;
};

const archiveBudget = (): ArchiveBudgetLimits => {
  const limits = {
    perMinute: positiveBudget('WEATHER_ARCHIVE_BUDGET_PER_MINUTE', '300'),
    perHour: positiveBudget('WEATHER_ARCHIVE_BUDGET_PER_HOUR', '2500'),
    perDay: positiveBudget('WEATHER_ARCHIVE_BUDGET_PER_DAY', '5000')
  };
  if (limits.perMinute > limits.perHour) {
    throw invalidConfiguration(
      'WEATHER_ARCHIVE_BUDGET_PER_MINUTE must not exceed WEATHER_ARCHIVE_BUDGET_PER_HOUR'
    );
  }
  if (limits.perHour > limits.perDay) {
    throw invalidConfiguration(
      'WEATHER_ARCHIVE_BUDGET_PER_HOUR must not exceed WEATHER_ARCHIVE_BUDGET_PER_DAY'
    );
  }
  return limits;
};

const runMaxDurationMs = (): number => {
  const duration = env
    .get('WEATHER_RUN_MAX_DURATION_MS')
    .default('18000000')
    .asIntPositive();
  if (duration < 1 || duration > MAX_TIMER_DELAY_MS) {
    throw invalidConfiguration(
      `WEATHER_RUN_MAX_DURATION_MS must be an integer from 1 to ${MAX_TIMER_DELAY_MS}`
    );
  }
  return duration;
};

function loadWeatherWorkerConfig() {
  loadEnvFile();

  return {
    backfillIntervalMs: env
      .get('WEATHER_BACKFILL_INTERVAL_MS')
      .default('21600000')
      .asIntPositive(),
    archiveUrl: env
      .get('OPEN_METEO_ARCHIVE_URL')
      .default('https://archive-api.open-meteo.com/v1/archive')
      .asUrlString(),
    httpTimeoutMs: env
      .get('WEATHER_HTTP_TIMEOUT_MS')
      .default('10000')
      .asIntPositive(),
    archiveChunkDays: archiveChunkDays(),
    archiveBudget: archiveBudget(),
    runMaxDurationMs: runMaxDurationMs()
  };
}

export type WeatherWorkerConfig = ReturnType<typeof loadWeatherWorkerConfig>;

let cachedConfig: WeatherWorkerConfig | undefined;

export const getWeatherWorkerConfig = (): WeatherWorkerConfig => {
  cachedConfig ??= loadWeatherWorkerConfig();
  return cachedConfig;
};

export const resetWeatherWorkerConfigCache = (): void => {
  cachedConfig = undefined;
};
