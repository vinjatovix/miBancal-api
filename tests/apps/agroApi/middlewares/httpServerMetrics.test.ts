import type { Mock } from 'vitest';

import { createHttpServerMetricsMiddleware } from '../../../../src/apps/agroApi/middlewares/httpServerMetrics.js';
import {
  buildInMemoryMeter,
  type CollectedHistogramPoint,
  type InMemoryMeter,
  isHistogramPoint
} from '../../../Contexts/shared/infrastructure/telemetry/__fixtures__/inMemoryMetrics.js';
import {
  asExpressResponse,
  buildFakeRequest,
  buildFakeResponse,
  type FakeResponse
} from './fixtures/requestLoggerFakes.js';

const DURATION_METRIC = 'http.server.request.duration';
const EXPECTED_BUCKETS = [
  0.005, 0.01, 0.025, 0.05, 0.075, 0.1, 0.15, 0.25, 0.5, 0.75, 1, 2.5, 5, 7.5,
  10
];

type RequestShape = Parameters<typeof buildFakeRequest>[0];

describe('createHttpServerMetricsMiddleware', () => {
  let metrics: InMemoryMeter;

  beforeEach(() => {
    metrics = buildInMemoryMeter();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const handle = (
    requestShape: RequestShape,
    response: FakeResponse = buildFakeResponse()
  ): { response: FakeResponse; next: Mock } => {
    const middleware = createHttpServerMetricsMiddleware(metrics.meter);
    const next = vi.fn();
    middleware(
      buildFakeRequest(requestShape),
      asExpressResponse(response),
      next
    );
    return { response, next };
  };

  const collectPoints = async (): Promise<CollectedHistogramPoint[]> => {
    const metric = await metrics.collectMetric(DURATION_METRIC);
    return (metric?.points ?? []).filter(isHistogramPoint);
  };

  const onlyPoint = async (): Promise<CollectedHistogramPoint> => {
    const points = await collectPoints();
    expect(points).toHaveLength(1);
    const [point] = points;
    if (point === undefined) throw new TypeError('Nothing was recorded');
    return point;
  };

  it('should describe the request duration in seconds with the latency budgets as bucket edges', async () => {
    const { response } = handle({ routePath: '/beds' });
    response.emit('finish');

    const metric = await metrics.collectMetric(DURATION_METRIC);

    expect(metric?.descriptor).toMatchObject({
      name: DURATION_METRIC,
      unit: 's'
    });
    expect((await onlyPoint()).boundaries).toEqual(EXPECTED_BUCKETS);
  });

  it('should keep personal data of the path and query out of the attributes', async () => {
    const email = 'seeded.grower@example.com';
    const { response } = handle({
      routePath: '/:idOrSlug',
      baseUrl: '/api/v1/users',
      path: `/${email}`,
      originalUrl: `/api/v1/users/${email}?email=${email}`
    });

    response.emit('finish');

    expect(JSON.stringify((await onlyPoint()).attributes)).not.toContain(email);
  });

  it('should record a finished request with its method, route template and status', async () => {
    const { response } = handle(
      {
        method: 'POST',
        baseUrl: '/api/v1/beds',
        routePath: '/:id',
        path: '/api/v1/beds/0193c0de'
      },
      buildFakeResponse({ statusCode: 201 })
    );

    response.emit('finish');

    const point = await onlyPoint();
    expect(point.attributes).toEqual({
      'http.request.method': 'POST',
      'http.route': '/api/v1/beds/:id',
      'http.response.status_code': 201
    });
    expect(point.count).toBe(1);
  });

  it('should record the time from the request arriving to it finishing, in seconds', async () => {
    vi.spyOn(process.hrtime, 'bigint')
      .mockReturnValueOnce(1_000_000_000n)
      .mockReturnValueOnce(1_250_000_000n);
    const { response } = handle({ routePath: '/beds' });

    response.emit('finish');

    const point = await onlyPoint();
    expect(point.sum).toBe(0.25);
    expect(point.bucketCounts[EXPECTED_BUCKETS.indexOf(0.25)]).toBe(1);
  });

  it('should record a request once when it finishes and then closes', async () => {
    const { response } = handle({ routePath: '/beds' });

    response.emit('finish');
    response.emit('close');

    expect((await onlyPoint()).count).toBe(1);
  });

  it('should record an aborted request without a status and with the aborted error type', async () => {
    const { response } = handle(
      { baseUrl: '/api/v1', routePath: '/beds' },
      buildFakeResponse({ writableEnded: false })
    );

    response.emit('close');

    expect((await onlyPoint()).attributes).toEqual({
      'http.request.method': 'GET',
      'http.route': '/api/v1/beds',
      'error.type': 'aborted'
    });
  });

  it('should record with its status a request whose connection closed after it ended but before it finished', async () => {
    const { response } = handle(
      { baseUrl: '/api/v1', routePath: '/beds' },
      buildFakeResponse({ statusCode: 500 })
    );

    response.emit('close');

    const point = await onlyPoint();
    expect(point.attributes).toEqual({
      'http.request.method': 'GET',
      'http.route': '/api/v1/beds',
      'http.response.status_code': 500
    });
    expect(point.count).toBe(1);
  });

  it.each(['PURGE', 'PROPFIND', 'get'])(
    'should group the unknown method %s as other',
    async (method) => {
      const { response } = handle({ method, routePath: '/beds' });

      response.emit('finish');

      expect((await onlyPoint()).attributes['http.request.method']).toBe(
        '_OTHER'
      );
    }
  );

  it.each([
    'GET',
    'HEAD',
    'POST',
    'PUT',
    'DELETE',
    'CONNECT',
    'OPTIONS',
    'TRACE',
    'PATCH'
  ])('should keep the standard method %s', async (method) => {
    const { response } = handle({ method, routePath: '/beds' });

    response.emit('finish');

    expect((await onlyPoint()).attributes['http.request.method']).toBe(method);
  });

  it('should group a request that matched no route as unmatched', async () => {
    const { response } = handle(
      { path: '/no/such/route', originalUrl: '/no/such/route?token=secret' },
      buildFakeResponse({ statusCode: 404 })
    );

    response.emit('finish');

    expect((await onlyPoint()).attributes['http.route']).toBe('unmatched');
  });

  it('should hand the request on once and record nothing before it ends', async () => {
    const { next } = handle({ routePath: '/beds' });

    expect(next).toHaveBeenCalledTimes(1);
    expect(await collectPoints()).toHaveLength(0);
  });
});
