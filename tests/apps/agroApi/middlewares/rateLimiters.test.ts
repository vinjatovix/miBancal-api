import { readFileSync } from 'node:fs';
import path from 'node:path';

import express, {
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response
} from 'express';
import { rateLimit } from 'express-rate-limit';
import { load } from 'js-yaml';
import { assertResponseMatchesOpenApi } from 'pure-openapi-assert';
import request from 'supertest';

import {
  createAuthLimiter,
  createGlobalLimiter,
  createPasswordResetLimiter,
  createRegistrationLimiter,
  createUserRateLimiter
} from '../../../../src/apps/agroApi/middlewares/rateLimiters.js';
import type * as LoggerPlugin from '../../../../src/Contexts/shared/plugins/logger.plugin.js';
import { getClientIp } from '../../../../src/shared/infrastructure/http/real-ip.js';
import { random } from '../../../Contexts/shared/fixtures/random.js';
import { closeServer, listenOnLoopback } from './fixtures/loopbackServer.js';
import type * as RequestLoggerFakes from './fixtures/requestLoggerFakes.js';
import {
  buildRecordingLogger,
  componentLogger,
  type RecordingLogger
} from './fixtures/requestLoggerFakes.js';

jest.mock('../../../../src/Contexts/shared/plugins/logger.plugin.js', () => ({
  ...jest.requireActual<typeof LoggerPlugin>(
    '../../../../src/Contexts/shared/plugins/logger.plugin.js'
  ),
  buildLogger: jest.requireActual<typeof RequestLoggerFakes>(
    './fixtures/requestLoggerFakes.js'
  ).componentLogger
}));

const RATE_LIMIT_REACHED = 'Rate limit reached';
const RATE_LIMITER = 'agro.rate_limiter';
const METHOD = 'http.request.method';
const ROUTE = 'http.route';
const PATH = 'url.path';
const CLIENT_ADDRESS = 'client.address';
const USER_AGENT = 'user_agent.original';
const CLOUDFLARE_WORKER = 'cloudflare.worker';

const OPENAPI_SPEC_PATH = path.resolve(
  process.cwd(),
  'src/apps/agroApi/openapi/openapi.yaml'
);
const LIMIT = 5;
const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;
const LOOPBACK_ADDRESS = /^(::ffff:)?127\.0\.0\.1$/;
const neverSkip = (): boolean => false;

const MESSAGES = {
  global: 'Too many requests from this IP, please try again later',
  authentication: 'Too many authentication attempts, please try again later',
  registration: 'Too many registration attempts, please try again later',
  forgotPassword: 'Too many password reset attempts, please try again later',
  user: 'Too many requests, please try again later'
} as const;

const PER_ADDRESS_VALIDATION = {
  trustProxy: false,
  xForwardedForHeader: false
} as const;

const LIMIT_HEADERS = [
  'retry-after',
  'ratelimit-policy',
  'ratelimit-limit',
  'ratelimit-remaining',
  'ratelimit-reset'
] as const;

type ContractWithRefusalHeaders = {
  components: {
    responses: { TooManyRequestsError: { headers?: Record<string, unknown> } };
  };
};

const declaredLimitHeaders = (): string[] => {
  const { components } = load(
    readFileSync(OPENAPI_SPEC_PATH, 'utf8')
  ) as ContractWithRefusalHeaders;

  return Object.keys(
    components.responses.TooManyRequestsError.headers ?? {}
  ).map((name) => name.toLowerCase());
};

type Answer = {
  status: number;
  text: string;
  body: unknown;
  headers: Record<string, string>;
};

type SeriesOptions = {
  method?: 'get' | 'post';
  path?: string;
  headers?: Record<string, string>;
};

/** A route behind `limiter` that answers `status`. */
const appWith = (limiter: RequestHandler, status: number) => {
  const app = express();
  app.post('/limited', limiter, (_req, res) => {
    res.status(status).send();
  });

  return app;
};

/** The limiter runs before any route, so a refused request has no route. */
const appWithGlobalLimiter = (limiter: RequestHandler) => {
  const app = express();
  app.use(limiter);
  app.get('/known', (_req, res) => {
    res.status(200).send();
  });

  return app;
};

type Deferred = { promise: Promise<void>; resolve: () => void };

const deferred = (): Deferred => {
  const settled: Pick<Deferred, 'resolve'> = { resolve: () => undefined };
  const promise = new Promise<void>((resolve) => {
    settled.resolve = resolve;
  });

  return { promise, resolve: () => settled.resolve() };
};

type LateSignIn = { started: Deferred; finished: Deferred };

/** A sign-in that fails at once, or succeeds late when `x-late` arrives. */
const appWithLateSignIn = (limiter: RequestHandler, lateSignIn: LateSignIn) => {
  const app = express();
  app.post('/limited', limiter, async (req, res) => {
    if (req.headers['x-late'] === undefined) {
      res.status(401).send();
      return;
    }

    lateSignIn.started.resolve();
    await lateSignIn.finished.promise;
    res.status(200).send();
  });

  return app;
};

const signInFromHeader: RequestHandler = (req, res, next) => {
  const userId = req.headers['x-user'];
  if (typeof userId === 'string') {
    res.locals.user = { id: userId };
  }
  next();
};

/** A route behind the user limiter that keys off an `x-user` header. */
const appWithUserLimiter = ({
  max,
  logger = buildRecordingLogger()
}: {
  max: number;
  logger?: RecordingLogger;
}) => {
  const app = express();
  app.post(
    '/limited',
    signInFromHeader,
    createUserRateLimiter({ skip: neverSkip, logger, max }),
    (_req, res) => {
      res.status(200).send();
    }
  );

  return app;
};

const sendSeries = async (
  app: express.Express,
  count: number,
  { method = 'post', path = '/limited', headers = {} }: SeriesOptions = {}
): Promise<Answer[]> => {
  const server = await listenOnLoopback(app);
  const answers: Answer[] = [];

  try {
    for (let sent = 0; sent < count; sent += 1) {
      const response = await request(server)
        [method](path)
        .set({ ...headers, Connection: 'close' });
      answers.push({
        status: response.status,
        text: response.text,
        body: response.body as unknown,
        headers: response.headers
      });
    }
  } finally {
    await closeServer(server);
  }

  return answers;
};

const statusesOf = async (
  app: express.Express,
  count: number,
  options: SeriesOptions = {}
): Promise<number[]> =>
  (await sendSeries(app, count, options)).map(({ status }) => status);

const statusesForUser = (
  app: express.Express,
  userId: string,
  count: number
): Promise<number[]> =>
  statusesOf(app, count, { headers: { 'x-user': userId } });

const warningFields = (logger: RecordingLogger): Record<string, unknown>[] =>
  logger.warn.mock.calls.map(([, , fields]) => fields ?? {});

const onlyWarningFields = (
  logger: RecordingLogger
): Record<string, unknown> => {
  expect(logger.warn).toHaveBeenCalledTimes(1);

  return warningFields(logger)[0] ?? {};
};

const lastAnswer = (answers: Answer[]): Answer => {
  const answer = answers.at(-1);
  if (answer === undefined) {
    throw new TypeError('the series sent no request');
  }

  return answer;
};

const fixedRateLimitHeaders = (answer: Answer): Record<string, unknown> => ({
  policy: answer.headers['ratelimit-policy'],
  limit: answer.headers['ratelimit-limit'],
  remaining: answer.headers['ratelimit-remaining']
});

const comparableHeaderNames = (answer: Answer): string[] =>
  Object.keys(answer.headers)
    .filter((name) => name !== 'date')
    .sort((left, right) => left.localeCompare(right));

describe('rate limit config', () => {
  describe('registration limiter', () => {
    it('should count successful answers and refuse the sixth request', async () => {
      const app = appWith(createRegistrationLimiter({ skip: neverSkip }), 202);

      const statuses = await statusesOf(app, LIMIT + 1);

      expect(statuses).toEqual([...new Array<number>(LIMIT).fill(202), 429]);
    });
  });

  describe('auth limiter', () => {
    it('should not count successful answers', async () => {
      const app = appWith(createAuthLimiter({ skip: neverSkip }), 200);

      const statuses = await statusesOf(app, LIMIT + 1);

      expect(statuses).not.toContain(429);
    });

    it('should count failed answers and refuse the sixth request', async () => {
      const app = appWith(createAuthLimiter({ skip: neverSkip }), 400);

      const statuses = await statusesOf(app, LIMIT + 1);

      expect(statuses).toEqual([...new Array<number>(LIMIT).fill(400), 429]);
    });
  });

  describe('password reset limiter', () => {
    it('should count successful answers and refuse the sixth request', async () => {
      const app = appWith(createPasswordResetLimiter({ skip: neverSkip }), 202);

      const statuses = await statusesOf(app, LIMIT + 1);

      expect(statuses).toEqual([...new Array<number>(LIMIT).fill(202), 429]);
    });
  });

  describe('user rate limiter', () => {
    it('should count every request and refuse the one past the limit', async () => {
      const app = appWithUserLimiter({ max: 2 });

      const statuses = await statusesForUser(app, 'count-user', 3);

      expect(statuses).toEqual([200, 200, 429]);
    });

    it('should bucket each user independently', async () => {
      const app = appWithUserLimiter({ max: 2 });

      const exhaustedUser = await statusesForUser(app, 'indep-user-a', 3);
      const freshUser = await statusesForUser(app, 'indep-user-b', 1);

      expect(exhaustedUser).toEqual([200, 200, 429]);
      expect(freshUser).toEqual([200]);
    });

    it('should fall back to the client IP when unauthenticated', async () => {
      const app = appWithUserLimiter({ max: 2 });

      const statuses = await statusesOf(app, 3);

      expect(statuses).toEqual([200, 200, 429]);
    });
  });

  describe('clients behind the same CDN node', () => {
    const SHARED_CDN_NODE = '203.0.113.81';
    const FIRST_CLIENT = '198.51.100.7';
    const SECOND_CLIENT = '198.51.100.8';

    const headersOf = (client: string): Record<string, string> => ({
      'X-Real-IP': client,
      'X-Forwarded-For': `${client}, ${SHARED_CDN_NODE}`
    });

    it.each([
      { name: 'global', createLimiter: createGlobalLimiter },
      { name: 'authentication', createLimiter: createAuthLimiter },
      { name: 'registration', createLimiter: createRegistrationLimiter },
      { name: 'forgotPassword', createLimiter: createPasswordResetLimiter },
      { name: 'user', createLimiter: createUserRateLimiter }
    ])(
      'should give each one its own budget in the $name limiter',
      async ({ createLimiter }) => {
        const app = appWith(
          createLimiter({
            skip: neverSkip,
            logger: buildRecordingLogger(),
            max: 2
          }),
          401
        );
        app.set('trust proxy', 1);

        const exhausted = await statusesOf(app, 3, {
          headers: headersOf(FIRST_CLIENT)
        });
        const fresh = await statusesOf(app, 1, {
          headers: headersOf(SECOND_CLIENT)
        });

        expect(exhausted).toEqual([401, 401, 429]);
        expect(fresh).toEqual([401]);
      }
    );
  });

  describe('rate limit warning', () => {
    let logger: RecordingLogger;

    beforeEach(() => {
      logger = buildRecordingLogger();
    });

    it.each([
      { name: 'authentication', create: createAuthLimiter, status: 401 },
      { name: 'registration', create: createRegistrationLimiter, status: 200 },
      {
        name: 'forgotPassword',
        create: createPasswordResetLimiter,
        status: 200
      },
      { name: 'user', create: createUserRateLimiter, status: 200 }
    ])(
      'should write one rate limit warning naming the $name limiter at the first refusal',
      async ({ name, create, status }) => {
        const app = appWith(
          create({ skip: neverSkip, logger, max: 2 }),
          status
        );

        await sendSeries(app, 3);

        expect(logger.warn).toHaveBeenCalledTimes(1);
        expect(logger.warn).toHaveBeenCalledWith(
          RATE_LIMIT_REACHED,
          undefined,
          expect.objectContaining({
            [RATE_LIMITER]: name,
            [METHOD]: 'POST',
            [ROUTE]: '/limited',
            [PATH]: '/limited',
            [CLIENT_ADDRESS]: expect.stringMatching(LOOPBACK_ADDRESS) as unknown
          })
        );
        expect(logger.info).not.toHaveBeenCalled();
        expect(logger.error).not.toHaveBeenCalled();
      }
    );

    it('should name the global limiter with an unmatched route and the path without its query', async () => {
      const app = appWithGlobalLimiter(
        createGlobalLimiter({ skip: neverSkip, logger, max: 2 })
      );

      await sendSeries(app, 3, { method: 'get', path: '/.env?probe=1' });

      expect(onlyWarningFields(logger)).toEqual(
        expect.objectContaining({
          [RATE_LIMITER]: 'global',
          [METHOD]: 'GET',
          [ROUTE]: 'unmatched',
          [PATH]: '/.env'
        })
      );
    });

    it('should carry the user agent and the Cloudflare Worker zone when they arrive', async () => {
      const app = appWith(
        createRegistrationLimiter({ skip: neverSkip, logger, max: 2 }),
        200
      );

      await sendSeries(app, 3, {
        headers: {
          'User-Agent': 'scanner/1.0',
          'CF-Worker': 'example.workers.dev'
        }
      });

      expect(onlyWarningFields(logger)).toEqual(
        expect.objectContaining({
          [USER_AGENT]: 'scanner/1.0',
          [CLOUDFLARE_WORKER]: 'example.workers.dev'
        })
      );
    });

    it('should leave out the Worker zone when no Worker sent the request', async () => {
      const app = appWith(
        createRegistrationLimiter({ skip: neverSkip, logger, max: 2 }),
        200
      );

      await sendSeries(app, 3);

      expect(Object.keys(onlyWarningFields(logger))).not.toContain(
        CLOUDFLARE_WORKER
      );
    });

    it('should name the signed-in user on a user limiter warning', async () => {
      const app = appWithUserLimiter({ max: 2, logger });

      await statusesForUser(app, 'user-1', 3);

      expect(onlyWarningFields(logger)).toEqual(
        expect.objectContaining({ userId: 'user-1' })
      );
    });

    it('should name no user on a user limiter warning for an anonymous client', async () => {
      const app = appWithUserLimiter({ max: 2, logger });

      await sendSeries(app, 3);

      expect(Object.keys(onlyWarningFields(logger))).not.toContain('userId');
    });

    it('should name no user on a warning of a limiter other than the user limiter', async () => {
      const app = express();
      app.post(
        '/limited',
        (_req, res, next) => {
          res.locals.user = { id: 'user-1' };
          next();
        },
        createAuthLimiter({ skip: neverSkip, logger, max: 2 }),
        (_req, res) => {
          res.status(401).send();
        }
      );

      await sendSeries(app, 3);

      expect(Object.keys(onlyWarningFields(logger))).not.toContain('userId');
    });

    it('should write no further warning for later refusals in the same window', async () => {
      const app = appWith(
        createRegistrationLimiter({ skip: neverSkip, logger, max: 2 }),
        200
      );

      const statuses = await statusesOf(app, 8);

      expect(statuses.filter((status) => status === 429)).toHaveLength(6);
      expect(logger.warn).toHaveBeenCalledTimes(1);
    });

    it('should write one warning per limiter when one client exhausts two limiters', async () => {
      const app = express();
      app.post(
        '/a',
        createRegistrationLimiter({ skip: neverSkip, logger, max: 2 }),
        (_req, res) => {
          res.status(200).send();
        }
      );
      app.post(
        '/b',
        createPasswordResetLimiter({ skip: neverSkip, logger, max: 2 }),
        (_req, res) => {
          res.status(200).send();
        }
      );

      await sendSeries(app, 3, { path: '/a' });
      await sendSeries(app, 3, { path: '/b' });

      expect(
        warningFields(logger).map((fields) => fields[RATE_LIMITER])
      ).toEqual(['registration', 'forgotPassword']);
    });

    it('should write again once a new window is exhausted', async () => {
      const app = appWith(
        createRegistrationLimiter({
          skip: neverSkip,
          logger,
          windowMs: 1_000,
          max: 1
        }),
        200
      );

      await sendSeries(app, 2);
      expect(logger.warn).toHaveBeenCalledTimes(1);

      await new Promise((resolve) => setTimeout(resolve, 1_200));
      await sendSeries(app, 2);

      expect(logger.warn).toHaveBeenCalledTimes(2);
    });

    it('should write no second warning when a late successful sign-in lowers the count', async () => {
      const lateSignIn = { started: deferred(), finished: deferred() };
      const server = await listenOnLoopback(
        appWithLateSignIn(
          createAuthLimiter({ skip: neverSkip, logger, max: 2 }),
          lateSignIn
        )
      );
      const signIn = (headers: Record<string, string> = {}) =>
        request(server)
          .post('/limited')
          .set({ ...headers, Connection: 'close' });
      const statuses: number[] = [];

      try {
        statuses.push((await signIn()).status);
        const lateAnswer = signIn({ 'x-late': 'true' }).then(
          ({ status }) => status
        );
        await lateSignIn.started.promise;
        statuses.push((await signIn()).status);
        lateSignIn.finished.resolve();
        statuses.push(await lateAnswer, (await signIn()).status);
      } finally {
        lateSignIn.finished.resolve();
        await closeServer(server);
      }

      expect(statuses).toEqual([401, 429, 200, 429]);
      expect(logger.warn).toHaveBeenCalledTimes(1);
    });

    it('should write through the rateLimiter component logger by default', async () => {
      const defaultLogger = componentLogger('rateLimiter');
      defaultLogger.warn.mockClear();
      const app = appWith(
        createRegistrationLimiter({ skip: neverSkip, max: 2 }),
        200
      );

      await sendSeries(app, 3);

      expect(defaultLogger.warn).toHaveBeenCalledWith(
        RATE_LIMIT_REACHED,
        undefined,
        expect.objectContaining({ [RATE_LIMITER]: 'registration' })
      );
    });

    it('should answer the refusal unchanged and pass no error on when writing the warning fails', async () => {
      logger.warn.mockImplementation(() => {
        throw new Error('transport down');
      });
      const reachedErrorHandler = jest.fn();
      const app = appWith(
        createRegistrationLimiter({ skip: neverSkip, logger, max: 2 }),
        200
      );
      app.use(
        (error: unknown, _req: Request, _res: Response, next: NextFunction) => {
          reachedErrorHandler(error);
          next(error);
        }
      );

      const answers = await sendSeries(app, 3);

      expect(lastAnswer(answers)).toEqual(
        expect.objectContaining({
          status: 429,
          body: { message: MESSAGES.registration }
        })
      );
      expect(logger.warn).toHaveBeenCalledTimes(1);
      expect(reachedErrorHandler).not.toHaveBeenCalled();
    });
  });

  describe('refusal answer', () => {
    const twinOptions = {
      windowMs: FIFTEEN_MINUTES_MS,
      max: 2,
      standardHeaders: true,
      legacyHeaders: false
    } as const;

    it.each([
      {
        name: 'global',
        limiter: () =>
          createGlobalLimiter({
            skip: neverSkip,
            logger: buildRecordingLogger(),
            max: 2
          }),
        twin: () =>
          rateLimit({ ...twinOptions, message: { message: MESSAGES.global } })
      },
      {
        name: 'authentication',
        limiter: () =>
          createAuthLimiter({
            skip: neverSkip,
            logger: buildRecordingLogger(),
            max: 2
          }),
        twin: () =>
          rateLimit({
            ...twinOptions,
            message: { message: MESSAGES.authentication },
            keyGenerator: getClientIp,
            validate: PER_ADDRESS_VALIDATION,
            skipSuccessfulRequests: true
          })
      },
      {
        name: 'registration',
        limiter: () =>
          createRegistrationLimiter({
            skip: neverSkip,
            logger: buildRecordingLogger(),
            max: 2
          }),
        twin: () =>
          rateLimit({
            ...twinOptions,
            message: { message: MESSAGES.registration },
            keyGenerator: getClientIp,
            validate: PER_ADDRESS_VALIDATION,
            skipSuccessfulRequests: false
          })
      },
      {
        name: 'forgotPassword',
        limiter: () =>
          createPasswordResetLimiter({
            skip: neverSkip,
            logger: buildRecordingLogger(),
            max: 2
          }),
        twin: () =>
          rateLimit({
            ...twinOptions,
            message: { message: MESSAGES.forgotPassword },
            keyGenerator: getClientIp,
            validate: PER_ADDRESS_VALIDATION,
            skipSuccessfulRequests: false
          })
      },
      {
        name: 'user',
        limiter: () =>
          createUserRateLimiter({
            skip: neverSkip,
            logger: buildRecordingLogger(),
            max: 2
          }),
        // An anonymous client is keyed by address, as the user limiter does.
        twin: () =>
          rateLimit({
            ...twinOptions,
            message: { message: MESSAGES.user },
            keyGenerator: getClientIp,
            validate: PER_ADDRESS_VALIDATION
          })
      }
    ] as const)(
      'should refuse with the same answer as the library default for the $name limiter',
      async ({ name, limiter, twin }) => {
        const refused = lastAnswer(
          await sendSeries(appWith(limiter(), 401), 3)
        );
        const expected = lastAnswer(await sendSeries(appWith(twin(), 401), 3));

        expect(refused.status).toBe(429);
        expect(expected.status).toBe(429);
        expect(refused.body).toEqual({ message: MESSAGES[name] });
        expect(refused.headers['content-type']).toMatch(/^application\/json/);
        expect(refused.text).toBe(expected.text);
        expect(Object.keys(refused.headers)).toEqual(
          expect.arrayContaining([...LIMIT_HEADERS])
        );
        expect(comparableHeaderNames(refused)).toEqual(
          comparableHeaderNames(expected)
        );
        expect(fixedRateLimitHeaders(refused)).toEqual(
          fixedRateLimitHeaders(expected)
        );
        expect(
          Math.abs(
            Number(refused.headers['ratelimit-reset']) -
              Number(expected.headers['ratelimit-reset'])
          )
        ).toBeLessThanOrEqual(1);
        expect(
          Math.abs(
            Number(refused.headers['retry-after']) -
              Number(expected.headers['retry-after'])
          )
        ).toBeLessThanOrEqual(1);
        expect(
          Object.keys(refused.headers).filter((header) =>
            header.startsWith('x-ratelimit-')
          )
        ).toEqual([]);
      }
    );

    it('should have every header of the limit declared in the contract', () => {
      expect(new Set(declaredLimitHeaders())).toEqual(new Set(LIMIT_HEADERS));
    });

    it.each([
      {
        name: 'global',
        create: createGlobalLimiter,
        method: 'POST',
        operation: '/api/v1/locations/{id}/invited-emails'
      },
      {
        name: 'authentication',
        create: createAuthLimiter,
        method: 'POST',
        operation: '/api/v1/auth/login'
      },
      {
        name: 'registration',
        create: createRegistrationLimiter,
        method: 'POST',
        operation: '/api/v1/auth/register'
      },
      {
        name: 'forgotPassword',
        create: createPasswordResetLimiter,
        method: 'POST',
        operation: '/api/v1/auth/password/forgot'
      },
      {
        name: 'user',
        create: createUserRateLimiter,
        method: 'GET',
        operation: '/api/v1/bookmarks'
      }
    ])(
      'should refuse as the contract declares for the $name limiter',
      async ({ create, method, operation }) => {
        const limiter = create({
          skip: neverSkip,
          logger: buildRecordingLogger(),
          max: 1
        });

        const refused = lastAnswer(await sendSeries(appWith(limiter, 401), 2));

        expect(refused.status).toBe(429);
        await assertResponseMatchesOpenApi({
          specPath: OPENAPI_SPEC_PATH,
          path: operation.replace('{id}', random.uuid()),
          method,
          status: refused.status,
          body: refused.body,
          headers: refused.headers
        });
      }
    );
  });
});
