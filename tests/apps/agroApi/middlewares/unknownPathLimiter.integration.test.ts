import type { Server } from 'node:http';
import express, { Router, type Express } from 'express';
import request from 'supertest';

import { errorHandler } from '../../../../src/apps/agroApi/middlewares/errorHandler.js';
import { RATE_LIMIT_REACHED } from '../../../../src/apps/agroApi/middlewares/helpers/index.js';
import {
  answerUnknownPath,
  createHttpServerMetricsMiddleware,
  createRequestLoggerMiddleware,
  createUnknownPathLimiter
} from '../../../../src/apps/agroApi/middlewares/index.js';
import { createGlobalLimiter } from '../../../../src/apps/agroApi/middlewares/rateLimiters.js';
import { REQUEST_COMPLETED } from '../../../../src/apps/agroApi/middlewares/requestLogger.js';
import { createDocumentationRouter } from '../../../../src/apps/agroApi/openapi/documentationRouter.js';
import { mountRequestIntake } from '../../../../src/apps/agroApi/requestIntake.js';
import { createError } from '../../../../src/shared/errors/index.js';
import {
  buildInMemoryMeter,
  type InMemoryMeter,
  isHistogramPoint
} from '../../../Contexts/shared/infrastructure/telemetry/__fixtures__/inMemoryMetrics.js';
import { closeServer, listenOnLoopback } from './fixtures/loopbackServer.js';
import {
  buildRecordingLogger,
  type RecordingLogger
} from './fixtures/requestLoggerFakes.js';
import { expectUnknownPathAnswer } from './fixtures/unknownPathAnswer.js';

const UNKNOWN_PATH_LIMIT = 10;
const DEFAULT_GLOBAL_LIMIT = 300;
const ONE_MINUTE_MS = 60 * 1000;
const WINDOW_MS = 15 * ONE_MINUTE_MS;
const SWEEP_LENGTH = 276;
const MANY = 20;
const SWEEPER = '203.0.113.7';
const NEIGHBOUR = '203.0.113.8';
const IPV6_SWEEPER = '2001:db8:0:1::1';
const IPV6_SAME_SUBNET = '2001:db8:0:2::1';
const APP_ORIGIN = 'https://garden.example';
const OTHER_APP_ORIGIN = 'https://orchard.example';
const UNKNOWN_ORIGIN = 'https://stranger.example';
const KNOWN_ROUTE = '/api/v1/plants';
const MISSING_RECORD = '/api/v1/plants/missing';
const WRITE_ROUTE = '/api/v1/beds';
const HEALTH = '/api/v1/health';
const DOCUMENTATION = '/docs/';
const DOCUMENTATION_FILES = [
  DOCUMENTATION,
  '/docs/swagger-ui.css',
  '/docs/swagger-ui-bundle.js',
  '/docs/swagger-ui-standalone-preset.js',
  '/docs/swagger-ui-init.js',
  '/docs/favicon-32x32.png',
  '/docs/favicon-16x16.png'
];
const REFUSAL_MESSAGE =
  'Too many requests from this IP, please try again later';
const MISSING_RECORD_MESSAGE = 'Plant not found';
const DURATION_METRIC = 'http.server.request.duration';
const ROUTE = 'http.route';
const STATUS = 'http.response.status_code';

type AppSetup = { globalLimit?: number; followsEnvironment?: boolean };

type Method = 'get' | 'head' | 'post' | 'options';

type Client = { address?: string; origin?: string; method?: Method };

const buildRoutes = (): Router => {
  const router = Router();
  router.get(KNOWN_ROUTE, (_req, res) => {
    res.json({ data: [] });
  });
  router.get(MISSING_RECORD, (_req, _res, next) => {
    next(createError.notFound(MISSING_RECORD_MESSAGE));
  });
  router.post(WRITE_ROUTE, (_req, res) => {
    res.status(201).json({});
  });
  router.get(HEALTH, (_req, res) => {
    res.json({ status: 'ok' });
  });

  return router;
};

const buildApp = ({
  logger,
  metrics,
  globalLimit = DEFAULT_GLOBAL_LIMIT,
  followsEnvironment = false
}: AppSetup & {
  logger: RecordingLogger;
  metrics: InMemoryMeter;
}): Express => {
  const app = express();
  const allowedOrigins = [APP_ORIGIN, OTHER_APP_ORIGIN];
  const { refuseSweeper, countUnknownPath } = createUnknownPathLimiter(
    allowedOrigins,
    followsEnvironment ? { logger } : { logger, skip: () => false }
  );

  app.use(createHttpServerMetricsMiddleware(metrics.meter));
  mountRequestIntake(app, {
    allowedOrigins,
    jsonBodyLimit: 1024,
    formBodyLimit: 1024,
    refuseSweeper,
    limiter: createGlobalLimiter({
      logger,
      max: globalLimit,
      skip: () => false
    })
  });
  app.use(createRequestLoggerMiddleware(logger));
  app.use('/docs', createDocumentationRouter({ openapi: '3.0.3', paths: {} }));
  app.use(buildRoutes());
  app.use(countUnknownPath);
  app.use(answerUnknownPath);
  app.use(errorHandler({ logger }));

  return app;
};

describe('limit of unknown paths', () => {
  let server: Server;
  let logger: RecordingLogger;
  let metrics: InMemoryMeter;

  const start = async (setup: AppSetup = {}): Promise<void> => {
    logger = buildRecordingLogger();
    metrics = buildInMemoryMeter();
    server = await listenOnLoopback(buildApp({ ...setup, logger, metrics }));
  };

  const restart = async (setup: AppSetup): Promise<void> => {
    await closeServer(server);
    await start(setup);
  };

  const ask = (
    path: string,
    { address = SWEEPER, origin, method = 'get' }: Client = {}
  ): request.Test => {
    const pending = request(server)[method](path).set('X-Real-IP', address);

    return origin === undefined ? pending : pending.set('Origin', origin);
  };

  const statusesOf = async (
    count: number,
    pathOf: (index: number) => string,
    client?: Client
  ): Promise<number[]> => {
    const statuses: number[] = [];
    for (let sent = 0; sent < count; sent += 1) {
      statuses.push((await ask(pathOf(sent), client)).status);
    }

    return statuses;
  };

  const sweep = (count: number, client?: Client): Promise<number[]> =>
    statusesOf(count, (index) => `/no-such-path-${index}`, client);

  const useUpTheLimit = async (client?: Client): Promise<void> => {
    expect(await sweep(UNKNOWN_PATH_LIMIT, client)).toEqual(
      times(UNKNOWN_PATH_LIMIT, 404)
    );
  };

  const times = (count: number, status: number): number[] =>
    new Array<number>(count).fill(status);

  const expectStatus = async (
    status: number,
    path: string,
    client?: Client
  ): Promise<void> => {
    expect((await ask(path, client)).status).toBe(status);
  };

  const refusalEntries = (): unknown[] =>
    logger.warn.mock.calls
      .filter(([message]) => message === RATE_LIMIT_REACHED)
      .map(([, , meta]) => meta);

  const moveClock = (elapsedMs: number): void => {
    const later = Date.now() + elapsedMs;
    jest.spyOn(Date, 'now').mockReturnValue(later);
  };

  beforeEach(async () => {
    await start();
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await closeServer(server);
  });

  describe('a client that sweeps', () => {
    it.each(['/one-more', DOCUMENTATION, KNOWN_ROUTE])(
      'should get 429 at %s after ten unknown paths',
      async (path) => {
        await useUpTheLimit();

        const refused = await ask(path);

        expect(refused.status).toBe(429);
        expect(refused.headers['content-type']).toMatch(/^application\/json/);
        expect(refused.body).toStrictEqual({ message: REFUSAL_MESSAGE });
        expect(refused.headers['ratelimit-limit']).toBe(
          String(UNKNOWN_PATH_LIMIT)
        );
        expect(Number(refused.headers['retry-after'])).toBeGreaterThan(0);
      }
    );

    it('should leave ten request entries and one refusal entry', async () => {
      const statuses = await sweep(SWEEP_LENGTH);

      expect(statuses.filter((status) => status === 404)).toHaveLength(
        UNKNOWN_PATH_LIMIT
      );
      expect(
        logger.info.mock.calls.filter(
          ([message]) => message === REQUEST_COMPLETED
        )
      ).toHaveLength(UNKNOWN_PATH_LIMIT);
      expect(refusalEntries()).toEqual([
        expect.objectContaining({
          'agro.rate_limiter': 'unknownPath',
          'client.address': SWEEPER,
          'url.path': `/no-such-path-${UNKNOWN_PATH_LIMIT}`
        })
      ]);
    });

    it('should still count in the request metric when it is refused', async () => {
      const refusals = 5;
      await useUpTheLimit();
      await sweep(refusals);

      const metric = await metrics.collectMetric(DURATION_METRIC);
      const refused = (metric?.points ?? [])
        .filter(isHistogramPoint)
        .filter(({ attributes }) => attributes[STATUS] === 429);

      expect(
        refused.map(({ attributes, count }) => [attributes[ROUTE], count])
      ).toEqual([['unmatched', refusals]]);
    });

    it('should stay refused until the window ends', async () => {
      await useUpTheLimit();

      moveClock(WINDOW_MS - ONE_MINUTE_MS);

      await expectStatus(429, '/one-more');
    });

    it('should start again when the window ends', async () => {
      await useUpTheLimit();
      await expectStatus(429, '/one-more');

      moveClock(WINDOW_MS + 1);

      await useUpTheLimit();
      await expectStatus(429, '/one-more');
      expect(refusalEntries()).toHaveLength(2);
    });

    it('should not affect another address', async () => {
      await useUpTheLimit();
      await expectStatus(429, '/one-more');

      await expectStatus(404, '/one-more', { address: NEIGHBOUR });
    });

    it('should not get a new count with another IPv6 address of its subnet', async () => {
      await useUpTheLimit({ address: IPV6_SWEEPER });

      await expectStatus(429, '/one-more', { address: IPV6_SAME_SUBNET });
    });

    it.each<{ sweptPath: string; method: Method }>([
      { sweptPath: '/docs/.env', method: 'get' },
      { sweptPath: KNOWN_ROUTE, method: 'post' }
    ])(
      'should use up the limit with $method $sweptPath',
      async ({ sweptPath, method }) => {
        const statuses = await statusesOf(UNKNOWN_PATH_LIMIT, () => sweptPath, {
          method
        });

        expect(statuses).toEqual(times(UNKNOWN_PATH_LIMIT, 404));
        await expectStatus(429, '/one-more');
      }
    );
  });

  describe('a client that asks for what the API serves', () => {
    it('should not use the limit with records that do not exist', async () => {
      const statuses = await statusesOf(MANY, () => MISSING_RECORD);

      expect(statuses).toEqual(times(MANY, 404));
      await expectStatus(404, '/one-more');
    });

    it('should not use the limit with bodies that cannot be read', async () => {
      for (let sent = 0; sent < MANY; sent += 1) {
        const { status } = await ask(WRITE_ROUTE, { method: 'post' })
          .type('json')
          .send('{"notes":');

        expect(status).toBe(400);
      }

      await expectStatus(404, '/one-more');
    });

    it('should not use the limit with many requests at the same time', async () => {
      const answers = await Promise.all(
        Array.from({ length: 30 }, () => ask(KNOWN_ROUTE))
      );

      expect(answers.map(({ status }) => status)).toEqual(times(30, 200));
      await expectStatus(404, '/one-more');
    });

    it('should read the documentation many times', async () => {
      for (const file of DOCUMENTATION_FILES) {
        expect(await statusesOf(MANY, () => file)).toEqual(times(MANY, 200));
      }

      await expectStatus(404, '/one-more');
    });
  });

  describe('the web application', () => {
    it.each([APP_ORIGIN, OTHER_APP_ORIGIN])(
      'should get its usual answer from %s at a refused address',
      async (origin) => {
        await useUpTheLimit();
        await expectStatus(429, KNOWN_ROUTE);

        await expectStatus(200, KNOWN_ROUTE, { origin });
      }
    );

    it('should keep its general limit while the sweep of its address is refused', async () => {
      const requestsLeft = 5;
      const globalLimit = UNKNOWN_PATH_LIMIT + requestsLeft;
      await restart({ globalLimit });
      await useUpTheLimit();
      expect(await sweep(50)).toEqual(times(50, 429));

      const client = { origin: APP_ORIGIN };
      const statuses = await statusesOf(
        requestsLeft,
        () => KNOWN_ROUTE,
        client
      );
      const overTheGeneralLimit = await ask(KNOWN_ROUTE, client);

      expect(statuses).toEqual(times(requestsLeft, 200));
      expect(overTheGeneralLimit.status).toBe(429);
      expect(overTheGeneralLimit.headers['ratelimit-limit']).toBe(
        String(globalLimit)
      );
    });

    it('should not use the limit with unknown paths', async () => {
      expect(await sweep(MANY, { origin: APP_ORIGIN })).toEqual(
        times(MANY, 404)
      );

      await expectStatus(404, '/one-more');
    });

    it.each(['null', UNKNOWN_ORIGIN])(
      'should not be taken for a client with the origin %s',
      async (origin) => {
        await useUpTheLimit({ origin });

        await expectStatus(429, '/one-more', { origin });
      }
    );
  });

  describe('the paths that other services read', () => {
    it.each<Method>(['get', 'head'])(
      'should answer a %s of the health check at a refused address',
      async (method) => {
        await useUpTheLimit();

        await expectStatus(200, HEALTH, { method });
      }
    );

    it('should refuse another method on the health check at a refused address', async () => {
      await useUpTheLimit();

      await expectStatus(429, HEALTH, { method: 'post' });
    });

    it.each(['/favicon.ico', '/robots.txt'])(
      'should neither count nor refuse %s',
      async (path) => {
        expect(await statusesOf(MANY, () => path)).toEqual(times(MANY, 404));
        await useUpTheLimit();
        await expectStatus(429, '/one-more');

        expectUnknownPathAnswer(await ask(path));
      }
    );

    it('should not count the preflight requests of a browser', async () => {
      expect(await sweep(MANY, { method: 'options' })).toEqual(
        times(MANY, 204)
      );

      await expectStatus(404, '/one-more');
    });
  });

  describe('the environment', () => {
    it('should have no limit in the automatic tests', async () => {
      await restart({ followsEnvironment: true });

      expect(await sweep(UNKNOWN_PATH_LIMIT + 1)).toEqual(
        times(UNKNOWN_PATH_LIMIT + 1, 404)
      );
    });

    it('should have the limit in development', async () => {
      const environment = jest.replaceProperty(
        process.env,
        'NODE_ENV',
        'development'
      );

      try {
        await restart({ followsEnvironment: true });
        await useUpTheLimit();

        await expectStatus(429, '/one-more');
      } finally {
        environment.restore();
      }
    });
  });
});
