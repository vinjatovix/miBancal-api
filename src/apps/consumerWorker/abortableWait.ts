import { setTimeout as sleep } from 'node:timers/promises';

export type AbortableWait = (
  delayMs: number,
  signal: AbortSignal
) => Promise<void>;

export const waitUnlessAborted: AbortableWait = async (delayMs, signal) => {
  try {
    await sleep(delayMs, undefined, { signal });
  } catch (error: unknown) {
    if (!signal.aborted) throw error;
  }
};
