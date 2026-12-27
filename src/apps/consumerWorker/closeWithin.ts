import { createError } from '../../shared/errors/index.js';

export const CLOSE_LIMIT_MS = 15_000;

export const closeWithin = async (
  close: () => Promise<void>,
  limitMs: number = CLOSE_LIMIT_MS
): Promise<void> => {
  let timer: NodeJS.Timeout | undefined;
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(createError.internal(`Closing took longer than ${limitMs} ms`));
    }, limitMs);
  });

  try {
    await Promise.race([close(), limit]);
  } finally {
    clearTimeout(timer);
  }
};
