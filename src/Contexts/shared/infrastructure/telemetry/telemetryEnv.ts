const isFilled = (value: string | undefined): boolean =>
  value !== undefined && value.trim() !== '';

const isSdkDisabled = (env: NodeJS.ProcessEnv): boolean =>
  env.OTEL_SDK_DISABLED?.trim().toLowerCase() === 'true';

const hasLogsEndpoint = (env: NodeJS.ProcessEnv): boolean =>
  isFilled(env.OTEL_EXPORTER_OTLP_LOGS_ENDPOINT) ||
  isFilled(env.OTEL_EXPORTER_OTLP_ENDPOINT);

const hasMetricsEndpoint = (env: NodeJS.ProcessEnv): boolean =>
  isFilled(env.OTEL_EXPORTER_OTLP_METRICS_ENDPOINT) ||
  isFilled(env.OTEL_EXPORTER_OTLP_ENDPOINT);

const isTelemetryAllowed = (env: NodeJS.ProcessEnv): boolean =>
  env.NODE_ENV !== 'test' && !isSdkDisabled(env);

export const isLogExportEnabled = (env: NodeJS.ProcessEnv): boolean =>
  isTelemetryAllowed(env) && hasLogsEndpoint(env);

export const isMetricExportEnabled = (env: NodeJS.ProcessEnv): boolean =>
  isTelemetryAllowed(env) && hasMetricsEndpoint(env);

type BatchLimitName =
  | 'maxQueueSize'
  | 'maxExportBatchSize'
  | 'scheduledDelayMillis'
  | 'exportTimeoutMillis';

export type BatchLogProcessorLimits = Partial<Record<BatchLimitName, number>>;

const BATCH_LIMIT_VARIABLES: ReadonlyArray<readonly [BatchLimitName, string]> =
  [
    ['maxQueueSize', 'OTEL_BLRP_MAX_QUEUE_SIZE'],
    ['maxExportBatchSize', 'OTEL_BLRP_MAX_EXPORT_BATCH_SIZE'],
    ['scheduledDelayMillis', 'OTEL_BLRP_SCHEDULE_DELAY'],
    ['exportTimeoutMillis', 'OTEL_BLRP_EXPORT_TIMEOUT']
  ];

const positiveNumber = (value: string | undefined): number | undefined => {
  if (!isFilled(value)) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
};

// The SDK's batch processor takes its limits as options and, unlike NodeSDK's
// own env-built processor, does not read OTEL_BLRP_* itself.
export const batchLogProcessorLimits = (
  env: NodeJS.ProcessEnv
): BatchLogProcessorLimits => {
  const limits: BatchLogProcessorLimits = {};
  for (const [name, variable] of BATCH_LIMIT_VARIABLES) {
    const value = positiveNumber(env[variable]);
    if (value !== undefined) limits[name] = value;
  }
  return limits;
};

export type MetricReaderLimits = {
  exportIntervalMillis?: number;
  exportTimeoutMillis?: number;
};

const DEFAULT_METRIC_EXPORT_INTERVAL_MS = 60000;

// A reader built by hand does not read OTEL_METRIC_* itself, and its
// constructor throws when the timeout exceeds the interval; NodeSDK's own
// env-built reader clamps it the same way.
export const metricReaderLimits = (
  env: NodeJS.ProcessEnv
): MetricReaderLimits => {
  const limits: MetricReaderLimits = {};
  const interval = positiveNumber(env.OTEL_METRIC_EXPORT_INTERVAL);
  const timeout = positiveNumber(env.OTEL_METRIC_EXPORT_TIMEOUT);
  if (interval !== undefined) limits.exportIntervalMillis = interval;
  if (timeout !== undefined) {
    const effectiveInterval = interval ?? DEFAULT_METRIC_EXPORT_INTERVAL_MS;
    limits.exportTimeoutMillis = Math.min(timeout, effectiveInterval);
  }
  return limits;
};
