import { createRequestLoggerMiddleware } from '../../../../src/apps/agroApi/middlewares/requestLogger.js';
import {
  TELEMETRY_ATTRIBUTES,
  type TelemetryAttributes
} from '../../../../src/Contexts/shared/plugins/telemetryFields.js';
import {
  asExpressResponse,
  buildFakeRequest,
  buildFakeResponse,
  buildRecordingLogger,
  type FakeResponse,
  type RecordingLogger
} from './fixtures/requestLoggerFakes.js';

const METHOD = 'http.request.method';
const ROUTE = 'http.route';
const STATUS_CODE = 'http.response.status_code';
const DURATION_MS = 'http.server.request.duration_ms';
const REQUEST_ID = 'request.id';
const ABORTED = 'http.request.aborted';

type Handled = {
  logger: RecordingLogger;
  next: jest.Mock;
  response: FakeResponse;
};

const handle = (
  request = buildFakeRequest({ routePath: '/api/v1/beds/:id' }),
  response = buildFakeResponse()
): Handled => {
  const logger = buildRecordingLogger();
  const next = jest.fn();
  createRequestLoggerMiddleware(logger)(
    request,
    asExpressResponse(response),
    next
  );
  return { logger, next, response };
};

const attributesOf = (meta: unknown): TelemetryAttributes => {
  if (typeof meta !== 'object' || meta === null) {
    throw new TypeError('The log entry carries no meta');
  }
  const attributes: unknown = Reflect.get(meta, TELEMETRY_ATTRIBUTES);
  if (typeof attributes !== 'object' || attributes === null) {
    throw new TypeError('The log entry carries no telemetry attributes');
  }
  return attributes as TelemetryAttributes;
};

const infoAttributes = (logger: RecordingLogger): TelemetryAttributes =>
  attributesOf(logger.info.mock.calls[0]?.[1]);

const warnAttributes = (logger: RecordingLogger): TelemetryAttributes =>
  attributesOf(logger.warn.mock.calls[0]?.[2]);

describe('request logger middleware', () => {
  describe('a completed request', () => {
    it('should log one info entry whose message keeps the request text', () => {
      const { logger, response } = handle();

      response.emit('finish');

      expect(logger.info).toHaveBeenCalledTimes(1);
      expect(logger.info.mock.calls[0]?.[0]).toMatch(
        /^\[request\] 127\.0\.0\.1 200 GET \/api\/v1\/beds\/123 \d+\.\d{2}ms ua="unknown" requestId=none$/
      );
    });

    it('should send the method, route template, status, duration and abort flag', () => {
      const { logger, response } = handle(
        buildFakeRequest({
          method: 'PATCH',
          path: '/api/v1/beds/123',
          routePath: '/api/v1/beds/:id'
        }),
        buildFakeResponse({ statusCode: 204 })
      );

      response.emit('finish');

      expect(infoAttributes(logger)).toMatchObject({
        [METHOD]: 'PATCH',
        [ROUTE]: '/api/v1/beds/:id',
        [STATUS_CODE]: 204,
        [ABORTED]: false
      });
    });

    it('should write the path the client asked for, not the route template', () => {
      const { logger, response } = handle(
        buildFakeRequest({
          path: '/tomato',
          originalUrl: '/api/v1/plants/tomato?include=family',
          baseUrl: '/api/v1/plants',
          routePath: '/:idOrSlug'
        })
      );

      response.emit('finish');

      expect(logger.info.mock.calls[0]?.[0]).toContain(
        ' GET /api/v1/plants/tomato?include=family '
      );
      expect(infoAttributes(logger)[ROUTE]).toBe('/api/v1/plants/:idOrSlug');
    });

    it('should join the mount path and the route path into the template', () => {
      const { logger, response } = handle(
        buildFakeRequest({ baseUrl: '/api/v1', routePath: '/beds/:id' })
      );

      response.emit('finish');

      expect(infoAttributes(logger)[ROUTE]).toBe('/api/v1/beds/:id');
    });

    it('should send the duration in milliseconds with at most two decimals', () => {
      const { logger, response } = handle();

      response.emit('finish');

      const duration = infoAttributes(logger)[DURATION_MS];
      expect(typeof duration).toBe('number');
      expect(Number(duration)).toBeGreaterThanOrEqual(0);
      expect(String(duration)).toMatch(/^\d+(\.\d{1,2})?$/);
    });

    it('should group a request with no registered route under a fixed value', () => {
      const { logger, response } = handle(
        buildFakeRequest({ path: '/no-such-route' }),
        buildFakeResponse({ statusCode: 404 })
      );

      response.emit('finish');

      expect(infoAttributes(logger)[ROUTE]).toBe('unmatched');
      expect(logger.info.mock.calls[0]?.[0]).toContain('/no-such-route');
    });
  });

  describe('the request id', () => {
    it('should send the request id received in the header', () => {
      const { logger, response } = handle(
        buildFakeRequest({
          routePath: '/api/v1/health',
          headers: { 'x-request-id': 'qs-1' }
        })
      );

      response.emit('finish');

      expect(infoAttributes(logger)[REQUEST_ID]).toBe('qs-1');
      expect(logger.info.mock.calls[0]?.[0]).toContain('requestId=qs-1');
    });

    it('should leave the request id out when the header is missing', () => {
      const { logger, response } = handle();

      response.emit('finish');

      expect(infoAttributes(logger)).not.toHaveProperty([REQUEST_ID]);
      expect(logger.info.mock.calls[0]?.[0]).toContain('requestId=none');
    });
  });

  describe('a sensitive query', () => {
    it('should keep the query out of every field and redact it in the message', () => {
      const { logger, response } = handle(
        buildFakeRequest({
          path: '/api/v1/health',
          originalUrl: '/api/v1/health?token=secret',
          routePath: '/api/v1/health'
        })
      );

      response.emit('finish');

      const values = Object.values(infoAttributes(logger)).map(String);
      expect(values.some((value) => value.includes('secret'))).toBe(false);
      expect(values.some((value) => value.includes('?'))).toBe(false);
      expect(logger.info.mock.calls[0]?.[0]).toContain('token=%5BREDACTED%5D');
    });
  });

  describe('an aborted request', () => {
    it('should log one warning flagged as aborted and with no error', () => {
      const { logger, response } = handle(
        undefined,
        buildFakeResponse({ writableEnded: false })
      );

      response.emit('close');

      expect(logger.info).not.toHaveBeenCalled();
      expect(logger.warn).toHaveBeenCalledTimes(1);
      expect(logger.warn.mock.calls[0]?.[0]).toMatch(/ aborted=true$/);
      expect(logger.warn.mock.calls[0]?.[1]).toBeUndefined();
      expect(warnAttributes(logger)[ABORTED]).toBe(true);
    });
  });

  describe('logging once', () => {
    it('should log a request that finishes and then closes only once', () => {
      const { logger, response } = handle();

      response.emit('finish');
      response.emit('close');

      expect(logger.info).toHaveBeenCalledTimes(1);
      expect(logger.warn).not.toHaveBeenCalled();
    });
  });

  describe('the favicon', () => {
    it('should log nothing and hand the request on', () => {
      const { logger, next, response } = handle(
        buildFakeRequest({ path: '/favicon.ico' })
      );

      response.emit('finish');

      expect(next).toHaveBeenCalledTimes(1);
      expect(logger.info).not.toHaveBeenCalled();
    });
  });
});
