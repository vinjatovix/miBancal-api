import env from 'env-var';

import { loadEnvFile } from '../../../shared/infrastructure/config/loadEnvFile.js';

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
      .asIntPositive()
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
