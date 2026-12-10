import env from 'env-var';

import { parseDurationMs } from './parseDurationMs.js';

const VARIABLE = 'JWT_DEFAULT_DURATION';
const DEFAULT_SESSION_DURATION = '2h';

export type SessionDuration = {
  duration: string;
  durationMs: number;
};

// The API signs sessions with this lifetime and the consumer worker waits it
// out before erasing an account, so both read it, default included, here.
export const readSessionDuration = (): SessionDuration => {
  const duration = env
    .get(VARIABLE)
    .default(DEFAULT_SESSION_DURATION)
    .asString();

  return { duration, durationMs: parseDurationMs(VARIABLE, duration) };
};
