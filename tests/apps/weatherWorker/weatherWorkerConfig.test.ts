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
  'WEATHER_HTTP_TIMEOUT_MS',
  'WEATHER_ARCHIVE_CHUNK_DAYS',
  'WEATHER_ARCHIVE_BUDGET_PER_MINUTE',
  'WEATHER_ARCHIVE_BUDGET_PER_HOUR',
  'WEATHER_ARCHIVE_BUDGET_PER_DAY',
  'WEATHER_RUN_MAX_DURATION_MS'
] as const;

type WeatherConfigKey = (typeof WEATHER_CONFIG_KEYS)[number];

const snapshot = new Map<string, string | undefined>();

const clearWeatherConfigEnv = (): void => {
  for (const key of WEATHER_CONFIG_KEYS) {
    delete process.env[key];
  }
};

const withEnvironment = (
  values: Partial<Record<WeatherConfigKey, string>>
): void => {
  clearWeatherConfigEnv();
  for (const [key, value] of Object.entries(values)) {
    process.env[key] = value;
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

  it('applies the documented archive chunk and budget defaults', () => {
    clearWeatherConfigEnv();

    const config = getWeatherWorkerConfig();

    expect(config.archiveChunkDays).toBe(90);
    expect(config.archiveBudget).toEqual({
      perMinute: 300,
      perHour: 2_500,
      perDay: 5_000
    });
  });

  it('reads a custom archive chunk and budget', () => {
    withEnvironment({
      WEATHER_ARCHIVE_CHUNK_DAYS: '366',
      WEATHER_ARCHIVE_BUDGET_PER_MINUTE: '150.5',
      WEATHER_ARCHIVE_BUDGET_PER_HOUR: '1000',
      WEATHER_ARCHIVE_BUDGET_PER_DAY: '1000'
    });

    const config = getWeatherWorkerConfig();

    expect(config.archiveChunkDays).toBe(366);
    expect(config.archiveBudget).toEqual({
      perMinute: 150.5,
      perHour: 1_000,
      perDay: 1_000
    });
  });

  it.each(['0', '367', '12.5', '-1', 'ninety'])(
    'refuses an archive chunk of %s days at load',
    (chunkDays) => {
      withEnvironment({ WEATHER_ARCHIVE_CHUNK_DAYS: chunkDays });

      expect(() => getWeatherWorkerConfig()).toThrow();
    }
  );

  it.each([
    ['WEATHER_ARCHIVE_BUDGET_PER_MINUTE', '0'],
    ['WEATHER_ARCHIVE_BUDGET_PER_HOUR', '-10'],
    ['WEATHER_ARCHIVE_BUDGET_PER_DAY', 'plenty']
  ] as const)('refuses %s=%s at load', (key, value) => {
    withEnvironment({ [key]: value });

    expect(() => getWeatherWorkerConfig()).toThrow();
  });

  it.each([
    [
      'the minute above the hour',
      {
        WEATHER_ARCHIVE_BUDGET_PER_MINUTE: '3000',
        WEATHER_ARCHIVE_BUDGET_PER_HOUR: '2500'
      }
    ],
    [
      'the hour above the day',
      {
        WEATHER_ARCHIVE_BUDGET_PER_HOUR: '6000',
        WEATHER_ARCHIVE_BUDGET_PER_DAY: '5000'
      }
    ]
  ])('refuses budgets with %s at load', (_order, values) => {
    withEnvironment(values);

    expect(() => getWeatherWorkerConfig()).toThrow(
      /WEATHER_ARCHIVE_BUDGET_PER_/
    );
  });

  it('uses five hours as the default maximum run duration', () => {
    clearWeatherConfigEnv();

    const config = getWeatherWorkerConfig();

    expect(config.runMaxDurationMs).toBe(18_000_000);
  });

  it('reads a custom maximum run duration', () => {
    withEnvironment({ WEATHER_RUN_MAX_DURATION_MS: '60000' });

    const config = getWeatherWorkerConfig();

    expect(config.runMaxDurationMs).toBe(60_000);
  });

  it.each(['0', '-1', '1.5', 'abc', '2147483648'])(
    'rejects a maximum run duration of %s at load',
    (maxDuration) => {
      withEnvironment({ WEATHER_RUN_MAX_DURATION_MS: maxDuration });

      expect(() => getWeatherWorkerConfig()).toThrow(
        /WEATHER_RUN_MAX_DURATION_MS/
      );
    }
  );
});
