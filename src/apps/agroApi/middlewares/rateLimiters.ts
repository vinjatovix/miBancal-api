import type { Request, RequestHandler, Response } from 'express';
import {
  rateLimit,
  type AugmentedRequest,
  type Options,
  type RateLimitInfo
} from 'express-rate-limit';

import {
  buildLogger,
  type AppLogger
} from '../../../Contexts/shared/plugins/index.js';
import { getClientIp } from '../../../shared/infrastructure/http/real-ip.js';
import type { ApiErrorResponse } from '../shared/interfaces/ApiErrorResponse.js';
import {
  createReportedWindowGate,
  RATE_LIMIT_REACHED,
  rateLimitEntryFields,
  type RateLimiterName,
  type ReportedWindowGate
} from './helpers/index.js';

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

export const TOO_MANY_REQUESTS_FROM_ADDRESS =
  'Too many requests from this IP, please try again later';

type Skip = (req: Request) => boolean;

export type LimiterOverrides = {
  skip?: Skip;
  logger?: AppLogger;
  windowMs?: number;
  max?: number;
};

type LimiterPolicy = {
  name: RateLimiterName;
  message: string;
  max: number;
  keyOptions?: Partial<
    Pick<
      Options,
      'keyGenerator' | 'validate' | 'skipSuccessfulRequests' | 'store'
    >
  >;
  userIdOf?: (res: Response) => string | undefined;
};

export const PER_ADDRESS_VALIDATION = {
  trustProxy: false,
  xForwardedForHeader: false
} as const;

/** Limiters are off in the test suite, where every scenario shares one IP. */
export const skipInTests: Skip = (_req: Request) =>
  process.env.NODE_ENV === 'test';

const rateLimiterLogger = buildLogger('rateLimiter');

const signedInUserId = (res: Response): string | undefined => {
  const user = res.locals.user as { id?: unknown } | undefined;

  return typeof user?.id === 'string' ? user.id : undefined;
};

const rateLimitInfoOf = (req: Request): RateLimitInfo | undefined =>
  (req as AugmentedRequest)['rateLimit'];

const opensUnreportedWindow = (
  req: Request,
  isUnreportedWindow: ReportedWindowGate
): boolean => {
  const info = rateLimitInfoOf(req);

  return (
    info?.resetTime !== undefined &&
    isUnreportedWindow(info.key, info.resetTime.getTime(), Date.now())
  );
};

const reportRefusal = ({
  req,
  res,
  policy,
  logger
}: {
  req: Request;
  res: Response;
  policy: LimiterPolicy;
  logger: AppLogger;
}): void => {
  try {
    logger.warn(
      RATE_LIMIT_REACHED,
      undefined,
      rateLimitEntryFields({
        req,
        limiter: policy.name,
        userId: policy.userIdOf?.(res)
      })
    );
  } catch {
    // The refusal is already answered; a logger that throws must not reach
    // the error handler and turn a sent 429 into a second answer.
  }
};

const createRefusalHandler = (
  policy: LimiterPolicy,
  logger: AppLogger
): ((req: Request, res: Response) => void) => {
  const isUnreportedWindow = createReportedWindowGate();

  return (req, res) => {
    res.status(429);
    if (!res.writableEnded) {
      res.json({ message: policy.message } satisfies ApiErrorResponse);
    }

    if (opensUnreportedWindow(req, isUnreportedWindow)) {
      reportRefusal({ req, res, policy, logger });
    }
  };
};

export const createNamedLimiter = (
  policy: LimiterPolicy,
  {
    skip = skipInTests,
    logger = rateLimiterLogger,
    windowMs = FIFTEEN_MINUTES_MS,
    max = policy.max
  }: LimiterOverrides
): RequestHandler =>
  rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    ...policy.keyOptions,
    skip,
    handler: createRefusalHandler(policy, logger)
  });

/**
 * Per-IP ceiling over the whole surface and the backstop for anonymous
 * traffic. Interactive authenticated routes additionally carry a per-identity
 * budget via `userRateLimiter`; the auth routes keep their stricter limiters.
 */
export const createGlobalLimiter = (
  overrides: LimiterOverrides = {}
): RequestHandler =>
  createNamedLimiter(
    {
      name: 'global',
      max: 300,
      message: TOO_MANY_REQUESTS_FROM_ADDRESS,
      keyOptions: {
        validate: PER_ADDRESS_VALIDATION,
        keyGenerator: getClientIp
      }
    },
    overrides
  );

export const globalLimiter = createGlobalLimiter();

/** Counts failed attempts only: login, Google sign-in, GitHub sign-in, activation. */
export const createAuthLimiter = (
  overrides: LimiterOverrides = {}
): RequestHandler =>
  createNamedLimiter(
    {
      name: 'authentication',
      max: 5,
      message: 'Too many authentication attempts, please try again later',
      keyOptions: {
        validate: PER_ADDRESS_VALIDATION,
        skipSuccessfulRequests: true,
        keyGenerator: getClientIp
      }
    },
    overrides
  );

/**
 * Counts every request, for routes whose every answer is the same success and
 * may send an email: counting only failures would allow unlimited emails.
 */
const createEveryRequestLimiter = (
  name: RateLimiterName,
  message: string,
  overrides: LimiterOverrides
): RequestHandler =>
  createNamedLimiter(
    {
      name,
      max: 5,
      message,
      keyOptions: {
        validate: PER_ADDRESS_VALIDATION,
        keyGenerator: getClientIp,
        skipSuccessfulRequests: false
      }
    },
    overrides
  );

export const createRegistrationLimiter = (
  overrides: LimiterOverrides = {}
): RequestHandler =>
  createEveryRequestLimiter(
    'registration',
    'Too many registration attempts, please try again later',
    overrides
  );

export const authLimiter = createAuthLimiter();

export const registrationLimiter = createRegistrationLimiter();

export const createPasswordResetLimiter = (
  overrides: LimiterOverrides = {}
): RequestHandler =>
  createEveryRequestLimiter(
    'forgotPassword',
    'Too many password reset attempts, please try again later',
    overrides
  );

export const passwordResetLimiter = createPasswordResetLimiter();

const USER_RATE_LIMIT_MAX = 300;

/**
 * Keys authenticated requests by user (`res.locals.user.id`, set by `auth`),
 * so each identity carries its own budget even as it roams between IPs;
 * anonymous requests fall back to the client IP.
 */
const userOrIpKey = (req: Request, res: Response): string => {
  const userId = signedInUserId(res);

  return userId === undefined ? getClientIp(req) : `user:${userId}`;
};

/**
 * Per-identity limiter for interactive authenticated routes (catalogue
 * filtering, bookmark toggles): it bounds a single account's usage even as it
 * roams between IPs, while the global limiter stays the per-IP ceiling for all
 * traffic from one address. `max` is injectable for tests.
 */
export const createUserRateLimiter = (
  overrides: LimiterOverrides = {}
): RequestHandler =>
  createNamedLimiter(
    {
      name: 'user',
      max: USER_RATE_LIMIT_MAX,
      message: 'Too many requests, please try again later',
      keyOptions: {
        validate: PER_ADDRESS_VALIDATION,
        keyGenerator: userOrIpKey
      },
      userIdOf: signedInUserId
    },
    overrides
  );

export const userRateLimiter = createUserRateLimiter();
