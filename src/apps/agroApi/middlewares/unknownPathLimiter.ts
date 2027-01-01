import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { MemoryStore, type Store } from 'express-rate-limit';

import { getClientIp } from '../../../shared/infrastructure/http/real-ip.js';
import { API_PREFIXES } from '../routes/shared/index.js';
import { isReadRequest } from './helpers/index.js';
import {
  createNamedLimiter,
  PER_ADDRESS_VALIDATION,
  skipInTests,
  TOO_MANY_REQUESTS_FROM_ADDRESS,
  type LimiterOverrides
} from './rateLimiters.js';

const UNKNOWN_PATH_MAX = 10;

// The platform, browsers and search engines ask for these on their own, and a
// refusal of /robots.txt can stop a search engine from reading the API.
const PATHS_READ_BY_OTHER_SERVICES: ReadonlySet<string> = new Set([
  API_PREFIXES.health,
  '/favicon.ico',
  '/robots.txt'
]);

export type UnknownPathLimiter = {
  refuseSweeper: RequestHandler;
  countUnknownPath: RequestHandler;
};

const isReadByOtherServices = (req: Request): boolean =>
  isReadRequest(req) && PATHS_READ_BY_OTHER_SERVICES.has(req.path);

const comesFrom = (req: Request, origins: readonly string[]): boolean => {
  const origin = req.get('origin');

  return origin !== undefined && origins.includes(origin);
};

// A limiter always adds one before it decides. Here only an unknown path may
// add, and the gate runs before the API knows whether the path is unknown.
const createReadOnlyView = (counts: MemoryStore): Store => ({
  localKeys: true,
  init: (options) => counts.init(options),
  increment: async (key) => {
    const counted = await counts.get(key);

    return {
      totalHits: (counted?.totalHits ?? 0) + 1,
      resetTime: counted?.resetTime
    };
  },
  decrement: () => undefined,
  resetKey: (key) => counts.resetKey(key)
});

/**
 * `refuseSweeper` goes before the global limiter and `countUnknownPath` just
 * before the not found answer. Both must come from the same call, because they
 * share the counts.
 */
export const createUnknownPathLimiter = (
  allowedOrigins: readonly string[],
  overrides: LimiterOverrides = {}
): UnknownPathLimiter => {
  const counts = new MemoryStore();
  const isOff = overrides.skip ?? skipInTests;
  const skip = (req: Request): boolean =>
    isOff(req) || comesFrom(req, allowedOrigins) || isReadByOtherServices(req);

  const refuseSweeper = createNamedLimiter(
    {
      name: 'unknownPath',
      max: UNKNOWN_PATH_MAX,
      message: TOO_MANY_REQUESTS_FROM_ADDRESS,
      keyOptions: {
        validate: PER_ADDRESS_VALIDATION,
        keyGenerator: getClientIp,
        store: createReadOnlyView(counts)
      }
    },
    { ...overrides, skip }
  );

  const countUnknownPath = async (
    req: Request,
    _res: Response,
    next: NextFunction
  ): Promise<void> => {
    if (!skip(req)) {
      await counts.increment(getClientIp(req));
    }

    next();
  };

  return { refuseSweeper, countUnknownPath };
};
