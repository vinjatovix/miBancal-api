const isFilled = (value: string | undefined): boolean =>
  value !== undefined && value.trim() !== '';

const isSdkDisabled = (env: NodeJS.ProcessEnv): boolean =>
  env.OTEL_SDK_DISABLED?.trim().toLowerCase() === 'true';

const hasLogsEndpoint = (env: NodeJS.ProcessEnv): boolean =>
  isFilled(env.OTEL_EXPORTER_OTLP_LOGS_ENDPOINT) ||
  isFilled(env.OTEL_EXPORTER_OTLP_ENDPOINT);

export const isLogExportEnabled = (env: NodeJS.ProcessEnv): boolean => {
  if (env.NODE_ENV === 'test') return false;
  if (isSdkDisabled(env)) return false;
  return hasLogsEndpoint(env);
};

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
