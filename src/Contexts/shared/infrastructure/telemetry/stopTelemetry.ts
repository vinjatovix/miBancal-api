import {
  forgetStartedTelemetry,
  type StartedTelemetry,
  startedTelemetry
} from './startTelemetry.js';

const STOP_TIMEOUT_MS = 5000;

const waitAtMost = (
  timeoutMs: number
): { done: Promise<void>; cancel: () => void } => {
  let timer: NodeJS.Timeout | undefined;
  const done = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, timeoutMs);
    timer.unref();
  });
  return { done, cancel: () => clearTimeout(timer) };
};

const shutDownQuietly = async (telemetry: StartedTelemetry): Promise<void> => {
  try {
    await telemetry.shutdown();
  } catch {
    // A failed flush must not change how the process exits.
  }
};

export const stopTelemetry = async (
  telemetry: StartedTelemetry | undefined = startedTelemetry(),
  timeoutMs: number = STOP_TIMEOUT_MS
): Promise<void> => {
  if (telemetry === undefined) return;
  forgetStartedTelemetry();

  const deadline = waitAtMost(timeoutMs);
  await Promise.race([shutDownQuietly(telemetry), deadline.done]);
  deadline.cancel();
};
