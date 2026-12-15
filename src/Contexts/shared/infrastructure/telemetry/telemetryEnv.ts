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

const hasTracesEndpoint = (env: NodeJS.ProcessEnv): boolean =>
  isFilled(env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT) ||
  isFilled(env.OTEL_EXPORTER_OTLP_ENDPOINT);

const hasAnyExportEndpoint = (env: NodeJS.ProcessEnv): boolean =>
  hasLogsEndpoint(env) || hasMetricsEndpoint(env) || hasTracesEndpoint(env);

export const isExportConfigured = (env: NodeJS.ProcessEnv): boolean =>
  env.NODE_ENV !== 'test' && !isSdkDisabled(env) && hasAnyExportEndpoint(env);

export const LOCAL_ENVIRONMENT = 'local';

export const DEPLOYMENT_ENVIRONMENT_ATTRIBUTE = 'deployment.environment.name';

const DEPLOYED_ENVIRONMENTS: ReadonlySet<string> = new Set(['dev', 'prod']);

const decodeAttributeValue = (value: string): string => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

const attributeValue = (pair: string): string | undefined => {
  const separator = pair.indexOf('=');
  if (separator < 0) return undefined;
  if (pair.slice(0, separator).trim() !== DEPLOYMENT_ENVIRONMENT_ATTRIBUTE) {
    return undefined;
  }
  return decodeAttributeValue(pair.slice(separator + 1).trim());
};

export const deploymentEnvironment = (env: NodeJS.ProcessEnv): string => {
  const named = (env.OTEL_RESOURCE_ATTRIBUTES ?? '')
    .split(',')
    .map(attributeValue)
    .findLast(isFilled);
  return named ?? LOCAL_ENVIRONMENT;
};

const isDeployed = (env: NodeJS.ProcessEnv): boolean =>
  env.NODE_ENV === 'production';

export const isDeployedEnvironmentRefused = (env: NodeJS.ProcessEnv): boolean =>
  isDeployed(env) &&
  hasAnyExportEndpoint(env) &&
  !DEPLOYED_ENVIRONMENTS.has(deploymentEnvironment(env));

const isTelemetryAllowed = (env: NodeJS.ProcessEnv): boolean =>
  env.NODE_ENV !== 'test' &&
  !isSdkDisabled(env) &&
  !isDeployedEnvironmentRefused(env);

export const replicaInstanceId = (
  env: NodeJS.ProcessEnv
): string | undefined =>
  isFilled(env.RAILWAY_REPLICA_ID) ? env.RAILWAY_REPLICA_ID?.trim() : undefined;

export const isLogExportEnabled = (env: NodeJS.ProcessEnv): boolean =>
  isTelemetryAllowed(env) && hasLogsEndpoint(env);

export const isMetricExportEnabled = (env: NodeJS.ProcessEnv): boolean =>
  isTelemetryAllowed(env) && hasMetricsEndpoint(env);

export const isTraceExportEnabled = (env: NodeJS.ProcessEnv): boolean =>
  isTelemetryAllowed(env) && hasTracesEndpoint(env);

type BatchLimitName =
  | 'maxQueueSize'
  | 'maxExportBatchSize'
  | 'scheduledDelayMillis'
  | 'exportTimeoutMillis';

export type BatchProcessorLimits = Partial<Record<BatchLimitName, number>>;

type BatchProcessorPrefix = 'OTEL_BLRP' | 'OTEL_BSP';

const BATCH_LIMIT_SUFFIXES: ReadonlyArray<readonly [BatchLimitName, string]> = [
  ['maxQueueSize', 'MAX_QUEUE_SIZE'],
  ['maxExportBatchSize', 'MAX_EXPORT_BATCH_SIZE'],
  ['scheduledDelayMillis', 'SCHEDULE_DELAY'],
  ['exportTimeoutMillis', 'EXPORT_TIMEOUT']
];

const positiveNumber = (value: string | undefined): number | undefined => {
  if (!isFilled(value)) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
};

// The SDK's batch processors take their limits as options and, unlike NodeSDK's
// own env-built processors, do not read OTEL_BLRP_* or OTEL_BSP_* themselves.
const batchProcessorLimits = (
  env: NodeJS.ProcessEnv,
  prefix: BatchProcessorPrefix
): BatchProcessorLimits => {
  const limits: BatchProcessorLimits = {};
  for (const [name, suffix] of BATCH_LIMIT_SUFFIXES) {
    const value = positiveNumber(env[`${prefix}_${suffix}`]);
    if (value !== undefined) limits[name] = value;
  }
  return limits;
};

export const batchLogProcessorLimits = (
  env: NodeJS.ProcessEnv
): BatchProcessorLimits => batchProcessorLimits(env, 'OTEL_BLRP');

export const batchSpanProcessorLimits = (
  env: NodeJS.ProcessEnv
): BatchProcessorLimits => batchProcessorLimits(env, 'OTEL_BSP');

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
