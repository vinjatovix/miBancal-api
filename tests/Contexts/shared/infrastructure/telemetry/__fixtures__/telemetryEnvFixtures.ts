export const LOCAL_OTLP_ENDPOINT = 'http://localhost:4318';

export const buildTelemetryEnv = (
  overrides: NodeJS.ProcessEnv = {}
): NodeJS.ProcessEnv => ({
  NODE_ENV: 'development',
  ...overrides
});

export const buildExportingTelemetryEnv = (
  overrides: NodeJS.ProcessEnv = {}
): NodeJS.ProcessEnv =>
  buildTelemetryEnv({
    OTEL_EXPORTER_OTLP_ENDPOINT: LOCAL_OTLP_ENDPOINT,
    ...overrides
  });
