import env from 'env-var';

import { loadEnvFile } from '../../../../shared/infrastructure/config/loadEnvFile.js';
import { readSessionDuration } from '../../../../shared/infrastructure/config/sessionDuration.js';

function loadEnvs() {
  loadEnvFile();

  return {
    PORT: env.get('PORT').required().asPortNumber(),
    HOST: env.get('HOST').required().asString(),
    NODE_ENV: env.get('NODE_ENV').required().asString(),
    ALLOWED_ORIGINS: env.get('ALLOWED_ORIGINS').required().asString(),
    JSON_BODY_LIMIT: env.get('JSON_BODY_LIMIT').default('1mb').asString(),
    URL_ENCODED_BODY_LIMIT: env
      .get('URL_ENCODED_BODY_LIMIT')
      .default('1mb')
      .asString(),
    REQUEST_TIMEOUT_MS: env
      .get('REQUEST_TIMEOUT_MS')
      .default('30000')
      .asIntPositive(),
    HEADERS_TIMEOUT_MS: env
      .get('HEADERS_TIMEOUT_MS')
      .default('35000')
      .asIntPositive(),
    KEEP_ALIVE_TIMEOUT_MS: env
      .get('KEEP_ALIVE_TIMEOUT_MS')
      .default('5000')
      .asIntPositive(),
    TRUST_PROXY_HOPS: env.get('TRUST_PROXY_HOPS').default('2').asIntPositive(),
    MONGO_CONNECTION: env.get('MONGO_CONNECTION').required().asString(),
    MONGO_URL: env.get('MONGO_URL').required().asString(),
    MONGO_APP_NAME: env.get('MONGO_APP_NAME').required().asString(),
    MONGO_DB: env.get('MONGO_DB').required().asString(),
    MONGO_USERNAME: env.get('MONGO_USERNAME').required().asString(),
    MONGO_PASSWORD: env.get('MONGO_PASSWORD').required().asString(),
    MONGO_REPLICA_SET: env.get('MONGO_REPLICA_SET').required().asString(),
    JWT_SECRET: env.get('JWT_SECRET').required().asString(),
    JWT_DEFAULT_DURATION: readSessionDuration().duration,
    FRONTEND_BASE_URL: env
      .get('FRONTEND_BASE_URL')
      .required()
      .asUrlString()
      .replace(/\/$/, ''),
    GOOGLE_CLIENT_ID: env.get('GOOGLE_CLIENT_ID').required().asString(),
    GITHUB_CLIENT_ID: env.get('GITHUB_CLIENT_ID').required().asString(),
    GITHUB_CLIENT_SECRET: env.get('GITHUB_CLIENT_SECRET').required().asString(),
    GITHUB_REDIRECT_URI: env
      .get('GITHUB_REDIRECT_URI')
      .required()
      .asUrlString(),
    TERMS_VERSION: env.get('TERMS_VERSION').required().asString(),
    BCRYPT_SALT_ROUNDS: env
      .get('BCRYPT_SALT_ROUNDS')
      .default('12')
      .asIntPositive(),
    MAIL_FROM_ADDRESS: env.get('MAIL_FROM_ADDRESS').default('').asString(),
    MAIL_FROM_NAME: env.get('MAIL_FROM_NAME').default('').asString(),
    RESEND_API_KEY: env.get('RESEND_API_KEY').default('').asString(),
    MAIL_SEND_TIMEOUT_MS: env
      .get('MAIL_SEND_TIMEOUT_MS')
      .default('5000')
      .asIntPositive(),
    REDIS_URL: env.get('REDIS_URL').default('').asString(),
    CACHE_ENABLED: env.get('CACHE_ENABLED').default('true').asBool(),
    CACHE_CATALOG_TTL_SECONDS: env
      .get('CACHE_CATALOG_TTL_SECONDS')
      .default('86400')
      .asIntPositive(),
    CACHE_BACKEND_TIMEOUT_MS: env
      .get('CACHE_BACKEND_TIMEOUT_MS')
      .default('50')
      .asIntPositive(),
    CACHE_FALLBACK_TTL_SECONDS: env
      .get('CACHE_FALLBACK_TTL_SECONDS')
      .default('30')
      .asIntPositive(),
    CACHE_FALLBACK_MAX_ENTRIES: env
      .get('CACHE_FALLBACK_MAX_ENTRIES')
      .default('1000')
      .asIntPositive(),
    OPEN_METEO_FORECAST_URL: env
      .get('OPEN_METEO_FORECAST_URL')
      .default('https://api.open-meteo.com/v1/forecast')
      .asUrlString(),
    OPEN_METEO_ARCHIVE_URL: env
      .get('OPEN_METEO_ARCHIVE_URL')
      .default('https://archive-api.open-meteo.com/v1/archive')
      .asUrlString(),
    WEATHER_FORECAST_TTL_SECONDS: env
      .get('WEATHER_FORECAST_TTL_SECONDS')
      .default('7200')
      .asIntPositive(),
    WEATHER_FORECAST_STALE_GRACE_SECONDS: env
      .get('WEATHER_FORECAST_STALE_GRACE_SECONDS')
      .default('86400')
      .asIntPositive(),
    WEATHER_GEOHASH_PRECISION: env
      .get('WEATHER_GEOHASH_PRECISION')
      .default('6')
      .asIntPositive(),
    WEATHER_FORECAST_DAYS_DEFAULT: env
      .get('WEATHER_FORECAST_DAYS_DEFAULT')
      .default('7')
      .asIntPositive(),
    WEATHER_HISTORY_MAX_RANGE_DAYS: env
      .get('WEATHER_HISTORY_MAX_RANGE_DAYS')
      .default('366')
      .asIntPositive(),
    WEATHER_BACKFILL_INTERVAL_MS: env
      .get('WEATHER_BACKFILL_INTERVAL_MS')
      .default('21600000')
      .asIntPositive(),
    WEATHER_HTTP_TIMEOUT_MS: env
      .get('WEATHER_HTTP_TIMEOUT_MS')
      .default('10000')
      .asIntPositive(),
    TEST_LOGS: env.get('TEST_LOGS').default('false').asBool()
  };
}

export type Envs = ReturnType<typeof loadEnvs>;

let cachedEnvs: Envs | undefined;

export const getEnvs = (): Envs => {
  cachedEnvs ??= loadEnvs();
  return cachedEnvs;
};

export const resetEnvsCache = (): void => {
  cachedEnvs = undefined;
};
