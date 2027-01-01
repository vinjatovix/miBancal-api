import type { Request } from 'express';

import { clientHeaderFields, requestLogFields } from './requestLogContext.js';

export const RATE_LIMIT_REACHED = 'Rate limit reached';

export type RateLimiterName =
  | 'global'
  | 'authentication'
  | 'registration'
  | 'forgotPassword'
  | 'user'
  | 'unknownPath';

const RATE_LIMIT_ATTRIBUTE_NAMES = {
  limiter: 'agro.rate_limiter'
} as const;

export type ReportedWindowGate = (
  key: string,
  resetTimeMs: number,
  nowMs: number
) => boolean;

// The authentication limiter takes a late successful sign-in off the count, so
// a client can land exactly one over the limit twice in one window: only a
// record of the windows already reported keeps the warning to one per window.
export const createReportedWindowGate = (): ReportedWindowGate => {
  const reportedResetTimes = new Map<string, number>();

  const forgetEndedWindows = (nowMs: number): void => {
    for (const [key, resetTimeMs] of reportedResetTimes) {
      if (resetTimeMs < nowMs) {
        reportedResetTimes.delete(key);
      }
    }
  };

  return (key, resetTimeMs, nowMs) => {
    if (reportedResetTimes.get(key) === resetTimeMs) {
      return false;
    }

    forgetEndedWindows(nowMs);
    reportedResetTimes.set(key, resetTimeMs);

    return true;
  };
};

export const rateLimitEntryFields = ({
  req,
  limiter,
  userId
}: {
  req: Request;
  limiter: RateLimiterName;
  userId?: string | undefined;
}): Record<string, string> => ({
  [RATE_LIMIT_ATTRIBUTE_NAMES.limiter]: limiter,
  ...requestLogFields(req),
  ...clientHeaderFields(req),
  ...(userId ? { userId } : {})
});
