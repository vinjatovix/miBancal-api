import express, { type Express } from 'express';
import { rateLimit } from 'express-rate-limit';
import httpStatus from 'http-status';
import request from 'supertest';

import { answerUnknownPath } from '../../../../src/apps/agroApi/middlewares/answerUnknownPath.js';
import { errorHandler } from '../../../../src/apps/agroApi/middlewares/errorHandler.js';
import { createHttpServerMetricsMiddleware } from '../../../../src/apps/agroApi/middlewares/httpServerMetrics.js';
import type { AppLogger } from '../../../../src/Contexts/shared/plugins/index.js';
import {
  buildInMemoryMeter,
  type CollectedHistogramPoint,
  type InMemoryMeter,
  isHistogramPoint
} from '../../../Contexts/shared/infrastructure/telemetry/__fixtures__/inMemoryMetrics.js';

class MockAppLogger implements AppLogger {
  debug = jest.fn();
  info = jest.fn();
  warn = jest.fn();
  error = jest.fn();
}

const DURATION_METRIC = 'http.server.request.duration';
const BODY_LIMIT_BYTES = 1024;
const RATE_LIMIT_MAX = 3;
const THINGS_ROUTE = '/api/v1/things/:id';
const FIRST_ID = '0193c0de-aaaa-7000-8000-000000000001';
const SECOND_ID = '0193c0de-bbbb-7000-8000-000000000002';

const buildApp = (metrics: InMemoryMeter, rateLimitMax: number): Express => {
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
  const router = express.Router();
  router.get('/things/:id', (req, res) => {
    res.status(httpStatus.OK).json({ id: req.params.id });
  });
  router.post('/things/:id', (req, res) => {
    res.status(httpStatus.CREATED).json(req.body);
  });
  app.use('/api/v1', router);
  app.use(answerUnknownPath);
  app.use(errorHandler({ logger: new MockAppLogger() }));
  return app;
};

const collectPoints = async (
  metrics: InMemoryMeter
): Promise<CollectedHistogramPoint[]> => {
  const metric = await metrics.collectMetric(DURATION_METRIC);
  return (metric?.points ?? []).filter(isHistogramPoint);
};

const countFor = (
  points: CollectedHistogramPoint[],
  route: string,
  status: number
): number =>
  points
    .filter(
      (point) =>
        point.attributes['http.route'] === route &&
        point.attributes['http.response.status_code'] === status
    )
    .reduce((total, point) => total + point.count, 0);

describe('HTTP server metrics in front of the whole middleware chain', () => {
  let metrics: InMemoryMeter;

  beforeEach(() => {
    metrics = buildInMemoryMeter();
  });

  it('should group requests to the same route with different ids together', async () => {
    const app = buildApp(metrics, 100);

    await request(app).get(`/api/v1/things/${FIRST_ID}`);
    await request(app).get(`/api/v1/things/${SECOND_ID}`);

    const points = await collectPoints(metrics);
    expect(points).toHaveLength(1);
    expect(countFor(points, THINGS_ROUTE, httpStatus.OK)).toBe(2);
  });

  it('should count a malformed JSON body as a 400 before any route', async () => {
    const response = await request(buildApp(metrics, 100))
      .post(`/api/v1/things/${FIRST_ID}`)
      .set('Content-Type', 'application/json')
      .send('{"notes": ');

    expect(response.status).toBe(httpStatus.BAD_REQUEST);
    expect(
      countFor(
        await collectPoints(metrics),
        'unmatched',
        httpStatus.BAD_REQUEST
      )
    ).toBe(1);
  });

  it('should count a body over the limit as a 413 before any route', async () => {
    const response = await request(buildApp(metrics, 100))
      .post(`/api/v1/things/${FIRST_ID}`)
      .send({ notes: 'x'.repeat(BODY_LIMIT_BYTES * 2) });

    expect(response.status).toBe(httpStatus.REQUEST_ENTITY_TOO_LARGE);
    expect(
      countFor(
        await collectPoints(metrics),
        'unmatched',
        httpStatus.REQUEST_ENTITY_TOO_LARGE
      )
    ).toBe(1);
  });

  it('should count the requests the rate limiter rejects as 429 before any route', async () => {
    const app = buildApp(metrics, RATE_LIMIT_MAX);

    for (let sent = 0; sent < RATE_LIMIT_MAX + 1; sent += 1) {
      await request(app).get(`/api/v1/things/${FIRST_ID}`);
    }

    const points = await collectPoints(metrics);
    expect(countFor(points, THINGS_ROUTE, httpStatus.OK)).toBe(RATE_LIMIT_MAX);
    expect(countFor(points, 'unmatched', httpStatus.TOO_MANY_REQUESTS)).toBe(1);
  });

  it('should count a route that does not exist as a 404 without its path or query', async () => {
    const response = await request(buildApp(metrics, 100)).get(
      '/no/such/route?token=secret'
    );

    expect(response.status).toBe(httpStatus.NOT_FOUND);
    expect(
      countFor(await collectPoints(metrics), 'unmatched', httpStatus.NOT_FOUND)
    ).toBe(1);
  });

  it('should count every request once and never label one with its URL, query or ids', async () => {
    const app = buildApp(metrics, 100);
    const requests = [
      request(app).get(`/api/v1/things/${FIRST_ID}?token=secret`),
      request(app).get(`/api/v1/things/${SECOND_ID}`),
      request(app).post(`/api/v1/things/${FIRST_ID}`).send({ notes: 'ok' }),
      request(app).get('/no/such/route?token=secret')
    ];

    for (const pending of requests) {
      await pending;
    }

    const points = await collectPoints(metrics);
    const total = points.reduce((sum, point) => sum + point.count, 0);
    expect(total).toBe(requests.length);
    const labels = JSON.stringify(points.map((point) => point.attributes));
    for (const leaked of ['token', 'secret', '/no/such', FIRST_ID, SECOND_ID]) {
      expect(labels).not.toContain(leaked);
    }
  });
});
