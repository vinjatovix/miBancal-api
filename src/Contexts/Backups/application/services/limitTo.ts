import { WorkTooSlowException } from '../../domain/index.js';
import { untilAborted } from './untilAborted.js';

/** Ends with the signal, or after the time, also when the work does not. */
export const limitTo = async <T>(
  milliseconds: number,
  signal: AbortSignal,
  work: (limited: AbortSignal) => Promise<T>
): Promise<T> => {
  const limit = new AbortController();
  // Not `AbortSignal.timeout`: its timer does not keep the process alive.
  const timer = setTimeout(
    () => limit.abort(new WorkTooSlowException(milliseconds)),
    milliseconds
  );
  const limited = AbortSignal.any([signal, limit.signal]);

  try {
    return await untilAborted(limited, () => work(limited));
  } finally {
    clearTimeout(timer);
  }
};
