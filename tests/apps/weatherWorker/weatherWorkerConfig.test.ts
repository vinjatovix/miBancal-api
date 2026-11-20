import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest
} from '@jest/globals';

jest.mock('../../../src/shared/infrastructure/config/loadEnvFile.js', () => ({
  loadEnvFile: jest.fn()
}));

import {
  getWeatherWorkerConfig,
  resetWeatherWorkerConfigCache
} from '../../../src/apps/weatherWorker/config/weatherWorkerConfig.js';

const WEATHER_CONFIG_KEYS = [
  'WEATHER_BACKFILL_INTERVAL_MS',
  'OPEN_METEO_ARCHIVE_URL',
  'WEATHER_HTTP_TIMEOUT_MS'
] as const;

const snapshot = new Map<string, string | undefined>();

const clearWeatherConfigEnv = (): void => {
  for (const key of WEATHER_CONFIG_KEYS) {
    delete process.env[key];
  }
};

beforeEach(() => {
  for (const key of WEATHER_CONFIG_KEYS) {
    snapshot.set(key, process.env[key]);
  }
  resetWeatherWorkerConfigCache();
});

afterEach(() => {
  for (const key of WEATHER_CONFIG_KEYS) {
    const value = snapshot.get(key);
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
  resetWeatherWorkerConfigCache();
});

describe('weatherWorkerConfig', () => {
  it('applies documented defaults when environment variables are unset', () => {
    clearWeatherConfigEnv();

    const config = getWeatherWorkerConfig();

    expect(config.backfillIntervalMs).toBe(21_600_000);
    expect(config.archiveUrl).toBe(
      'https://archive-api.open-meteo.com/v1/archive'
    );
    expect(config.httpTimeoutMs).toBe(10_000);
  });

  it('reads custom values from environment variables', () => {
    clearWeatherConfigEnv();
    process.env.WEATHER_BACKFILL_INTERVAL_MS = '3600000';
    process.env.OPEN_METEO_ARCHIVE_URL = 'https://custom-archive.test/v1';
    process.env.WEATHER_HTTP_TIMEOUT_MS = '5000';

    const config = getWeatherWorkerConfig();

    expect(config.backfillIntervalMs).toBe(3_600_000);
    expect(config.archiveUrl).toBe('https://custom-archive.test/v1');
    expect(config.httpTimeoutMs).toBe(5_000);
  });
});
