/** Ends with the abort also when the work does not listen to it. */
export const untilAborted = async <T>(
  signal: AbortSignal,
  work: () => Promise<T>
): Promise<T> => {
  signal.throwIfAborted();
  const settled = new AbortController();
  const aborted = new Promise<never>((_resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason as Error), {
      once: true,
      signal: settled.signal
    });
  });

  try {
    return await Promise.race([work(), aborted]);
  } finally {
    settled.abort();
  }
};
