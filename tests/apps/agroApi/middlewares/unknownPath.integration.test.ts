import express, { type Express } from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import httpStatus from 'http-status';
import request from 'supertest';

import { errorHandler } from '../../../../src/apps/agroApi/middlewares/errorHandler.js';
import {
  answerUnknownPath,
  createHttpServerMetricsMiddleware,
  createRequestLoggerMiddleware,
  UNKNOWN_PATH_MESSAGE
} from '../../../../src/apps/agroApi/middlewares/index.js';
import { REQUEST_COMPLETED } from '../../../../src/apps/agroApi/middlewares/requestLogger.js';
import {
  buildInMemoryMeter,
  type CollectedHistogramPoint,
  type InMemoryMeter,
  isHistogramPoint
} from '../../../Contexts/shared/infrastructure/telemetry/__fixtures__/inMemoryMetrics.js';
import {
  buildRecordingLogger,
  type RecordingLogger
} from './fixtures/requestLoggerFakes.js';

const DURATION_METRIC = 'http.server.request.duration';
const BODY_LIMIT_BYTES = 1024;
const DEFAULT_RATE_LIMIT_MAX = 100;
const RATE_LIMIT_MAX = 3;
const UNMATCHED_ROUTE = 'unmatched';
const ROUTE_ATTRIBUTE = 'http.route';
const STATUS_ATTRIBUTE = 'http.response.status_code';
const THING_ID = '0193c0de-aaaa-7000-8000-000000000001';
const THING_PATH = `/api/v1/things/${THING_ID}`;
const UNKNOWN_PATH = '/api/v1/no-such-resource';
const UNKNOWN_PATH_WITH_QUERY = '/x?token=secret';
const BAD_ENCODING = '%E0%A4%A';

type TestApp = {
  app: Express;
  metrics: InMemoryMeter;
  logger: RecordingLogger;
  handlerCalls: jest.Mock;
};

const buildApp = (rateLimitMax = DEFAULT_RATE_LIMIT_MAX): TestApp => {
  const metrics = buildInMemoryMeter();
  const logger = buildRecordingLogger();
  const handlerCalls = jest.fn();
  const app = express();

  app.use(createHttpServerMetricsMiddleware(metrics.meter));
  app.use(
    rateLimit({
      windowMs: 60_000,
      max: rateLimitMax,
      standardHeaders: true,
      legacyHeaders: false
    })
  );
  app.use(express.json({ limit: BODY_LIMIT_BYTES }));
  app.use(helmet.hidePoweredBy());
  app.use(createRequestLoggerMiddleware(logger));

  const router = express.Router();
  router.get('/things/:id', (req, res) => {
    handlerCalls();
    res.status(httpStatus.OK).json({ id: req.params.id });
  });
  router.post('/things/:id', (req, res) => {
    handlerCalls();
    res.status(httpStatus.CREATED).json(req.body);
  });
  app.use('/api/v1', router);
  app.use(answerUnknownPath);
  app.use(errorHandler({ logger }));

  return { app, metrics, logger, handlerCalls };
};

const expectUnknownPathAnswer = (response: request.Response): void => {
  expect(response.status).toBe(httpStatus.NOT_FOUND);
  expect(response.headers['content-type']).toMatch(/^application\/json/);
  expect(response.body).toStrictEqual({ message: UNKNOWN_PATH_MESSAGE });
};

const collectPoints = async (
  metrics: InMemoryMeter
): Promise<CollectedHistogramPoint[]> => {
  const metric = await metrics.collectMetric(DURATION_METRIC);
  return (metric?.points ?? []).filter(isHistogramPoint);
};

describe('Answer to a path or method the API does not serve', () => {
  it('should answer the root with the JSON not found error', async () => {
    const response = await request(buildApp().app).get('/');

    expectUnknownPathAnswer(response);
  });

  it.each([['/api/v1/plants/x/y/z'], [UNKNOWN_PATH_WITH_QUERY]])(
    'should answer the unknown path %s with the same JSON not found error',
    async (path) => {
      const response = await request(buildApp().app).get(path);

      expectUnknownPathAnswer(response);
    }
  );

  it('should answer a POST to an unknown path with the JSON not found error', async () => {
    const response = await request(buildApp().app).post(UNKNOWN_PATH).send({});

    expectUnknownPathAnswer(response);
  });

  it('should answer a DELETE to an unknown path with the JSON not found error', async () => {
    const response = await request(buildApp().app).delete('/wp-admin');

    expectUnknownPathAnswer(response);
  });

  it('should answer a HEAD to an unknown path with a 404 and no body', async () => {
    const response = await request(buildApp().app).head(UNKNOWN_PATH);

    expect(response.status).toBe(httpStatus.NOT_FOUND);
    expect(response.headers['content-type']).toMatch(/^application\/json/);
    expect(response.text).toBeFalsy();
  });

  it('should never name the framework nor send HTML or the powered-by header', async () => {
    const response = await request(buildApp().app).get('/.env');

    expect(response.text).not.toContain('Cannot');
    expect(response.text).not.toContain('<');
    expect(response.headers['x-powered-by']).toBeUndefined();
  });

  it('should answer an unknown path with a bad percent-encoding with the JSON not found error', async () => {
    const response = await request(buildApp().app).get(`/${BAD_ENCODING}`);

    expectUnknownPathAnswer(response);
  });

  it.each([['patch'], ['put']] as const)(
    'should answer a %s to a real path that does not accept it with the JSON not found error and call no handler',
    async (method) => {
      const { app, handlerCalls } = buildApp();

      const response = await request(app)[method](THING_PATH).send({});

      expectUnknownPathAnswer(response);
      expect(handlerCalls).not.toHaveBeenCalled();
    }
  );

  it('should keep the answer of a real route', async () => {
    const response = await request(buildApp().app).get(THING_PATH);

    expect(response.status).toBe(httpStatus.OK);
    expect(response.body).toEqual({ id: THING_ID });
  });

  it('should keep the validation error of a real route whose parameter has a bad percent-encoding', async () => {
    const response = await request(buildApp().app).get(
      `/api/v1/things/${BAD_ENCODING}`
    );

    expect(response.status).toBe(httpStatus.BAD_REQUEST);
    expect(response.body).toStrictEqual({
      message: expect.any(String) as unknown,
      errors: { id: expect.any(String) as unknown }
    });
  });

  it('should count an unknown path once in the request metric as unmatched without its path or query', async () => {
    const { app, metrics } = buildApp();

    await request(app).get(UNKNOWN_PATH_WITH_QUERY);

    const points = await collectPoints(metrics);
    expect(points).toHaveLength(1);
    expect(points[0]?.count).toBe(1);
    expect(points[0]?.attributes[ROUTE_ATTRIBUTE]).toBe(UNMATCHED_ROUTE);
    expect(points[0]?.attributes[STATUS_ATTRIBUTE]).toBe(httpStatus.NOT_FOUND);
    const labels = JSON.stringify(points[0]?.attributes);
    for (const leaked of ['/x', 'token', 'secret', '{*splat}']) {
      expect(labels).not.toContain(leaked);
    }
  });

  it('should write one request log entry labelled unmatched and no warning or error', async () => {
    const { app, logger } = buildApp();

    await request(app).get(UNKNOWN_PATH_WITH_QUERY);

    expect(logger.info).toHaveBeenCalledTimes(1);
    expect(logger.info).toHaveBeenCalledWith(
      REQUEST_COMPLETED,
      expect.objectContaining({
        [ROUTE_ATTRIBUTE]: UNMATCHED_ROUTE,
        'url.path': '/x',
        [STATUS_ATTRIBUTE]: httpStatus.NOT_FOUND,
        'client.address': expect.any(String) as unknown
      })
    );
    expect(logger.warn).not.toHaveBeenCalled();
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('should let the global rate limiter answer a client over the limit before the not found error', async () => {
    const { app } = buildApp(RATE_LIMIT_MAX);

    for (let sent = 0; sent < RATE_LIMIT_MAX; sent += 1) {
      expectUnknownPathAnswer(await request(app).get(UNKNOWN_PATH));
    }
    const response = await request(app).get(UNKNOWN_PATH);

    expect(response.status).toBe(httpStatus.TOO_MANY_REQUESTS);
    expect(response.body).not.toEqual({ message: UNKNOWN_PATH_MESSAGE });
  });
});
