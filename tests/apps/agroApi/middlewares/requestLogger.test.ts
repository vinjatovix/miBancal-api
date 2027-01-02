import type { Mock } from 'vitest';

import {
  createRequestLoggerMiddleware,
  REQUEST_ABORTED,
  REQUEST_COMPLETED
} from '../../../../src/apps/agroApi/middlewares/requestLogger.js';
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
const PATH = 'url.path';
const CLIENT_ADDRESS = 'client.address';
const USER_AGENT = 'user_agent.original';
const CLOUDFLARE_WORKER = 'cloudflare.worker';

type Handled = {
  logger: RecordingLogger;
  next: Mock;
  response: FakeResponse;
};

const handle = (
  request = buildFakeRequest({ routePath: '/api/v1/beds/:id' }),
  response = buildFakeResponse()
): Handled => {
  const logger = buildRecordingLogger();
  const next = vi.fn();
  createRequestLoggerMiddleware(logger)(
    request,
    asExpressResponse(response),
    next
  );
  return { logger, next, response };
};

const completedFields = (
  request = buildFakeRequest({ routePath: '/api/v1/beds/:id' }),
  response = buildFakeResponse()
): Record<string, unknown> => {
  const handled = handle(request, response);
  handled.response.emit('finish');
  return handled.logger.info.mock.calls[0]?.[1] ?? {};
};

describe('request logger middleware', () => {
  describe('a completed request', () => {
    it('should log one info entry with a fixed message', () => {
      const { logger, response } = handle();

      response.emit('finish');

      expect(logger.info).toHaveBeenCalledTimes(1);
      expect(logger.info.mock.calls[0]?.[0]).toBe(REQUEST_COMPLETED);
    });

    it('should carry the request data as named fields', () => {
      const fields = completedFields(
        buildFakeRequest({
          method: 'PATCH',
          path: '/api/v1/beds/123',
          routePath: '/api/v1/beds/:id',
          ip: '203.0.113.7',
          headers: {
            'x-request-id': 'qs-1',
            'user-agent': 'curl/8.0',
            origin: 'https://app.example',
            referer: 'https://app.example/garden',
            'cf-worker': 'scanner.example'
          }
        }),
        buildFakeResponse({ statusCode: 204 })
      );

      expect(fields).toEqual({
        [METHOD]: 'PATCH',
        [ROUTE]: '/api/v1/beds/:id',
        [STATUS_CODE]: 204,
        [DURATION_MS]: expect.any(Number) as number,
        [ABORTED]: false,
        [REQUEST_ID]: 'qs-1',
        [PATH]: '/api/v1/beds/123',
        [CLIENT_ADDRESS]: '203.0.113.7',
        [USER_AGENT]: 'curl/8.0',
        origin: 'https://app.example',
        referer: 'https://app.example/garden',
        [CLOUDFLARE_WORKER]: 'scanner.example'
      });
    });

    it('should leave out the fields whose header is missing', () => {
      const fields = completedFields();

      for (const name of [
        REQUEST_ID,
        USER_AGENT,
        'origin',
        'referer',
        CLOUDFLARE_WORKER
      ]) {
        expect(fields).not.toHaveProperty([name]);
      }
    });

    it('should carry the path the client asked for without its query', () => {
      const fields = completedFields(
        buildFakeRequest({
          path: '/tomato',
          originalUrl: '/api/v1/plants/tomato?include=family',
          baseUrl: '/api/v1/plants',
          routePath: '/:idOrSlug'
        })
      );

      expect(fields[PATH]).toBe('/api/v1/plants/tomato');
      expect(fields[ROUTE]).toBe('/api/v1/plants/:idOrSlug');
    });

    it.each(['?token=abc#top', '#top'])(
      'should cut the referer before %s',
      (suffix) => {
        const fields = completedFields(
          buildFakeRequest({
            headers: { referer: `https://app.example/garden${suffix}` }
          })
        );

        expect(fields.referer).toBe('https://app.example/garden');
      }
    );

    it('should send the duration in milliseconds with at most two decimals', () => {
      const duration = completedFields()[DURATION_MS];

      expect(typeof duration).toBe('number');
      expect(Number(duration)).toBeGreaterThanOrEqual(0);
      expect(String(duration)).toMatch(/^\d+(\.\d{1,2})?$/);
    });

    it('should group a request with no registered route under a fixed value', () => {
      const fields = completedFields(
        buildFakeRequest({ path: '/no-such-route' }),
        buildFakeResponse({ statusCode: 404 })
      );

      expect(fields[ROUTE]).toBe('unmatched');
      expect(fields[PATH]).toBe('/no-such-route');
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
      expect(logger.warn.mock.calls[0]?.[0]).toBe(REQUEST_ABORTED);
      expect(logger.warn.mock.calls[0]?.[1]).toBeUndefined();
      expect(logger.warn.mock.calls[0]?.[2]?.[ABORTED]).toBe(true);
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

  describe('the health check', () => {
    const healthCheck = (response?: FakeResponse): ReturnType<typeof handle> =>
      handle(
        buildFakeRequest({
          path: '/api/v1/health',
          routePath: '/api/v1/health'
        }),
        response
      );

    it('should log nothing when it passes and hand the request on', () => {
      const { logger, next, response } = healthCheck();

      response.emit('finish');
      response.emit('close');

      expect(next).toHaveBeenCalledTimes(1);
      expect(logger.info).not.toHaveBeenCalled();
      expect(logger.warn).not.toHaveBeenCalled();
    });

    it.each([400, 503])('should log one that answers %i', (statusCode) => {
      const { logger, response } = healthCheck(
        buildFakeResponse({ statusCode })
      );

      response.emit('finish');

      expect(logger.info).toHaveBeenCalledTimes(1);
      expect(logger.info.mock.calls[0]?.[1]?.[STATUS_CODE]).toBe(statusCode);
    });

    it('should log one that is aborted', () => {
      const { logger, response } = healthCheck(
        buildFakeResponse({ writableEnded: false })
      );

      response.emit('close');

      expect(logger.warn).toHaveBeenCalledTimes(1);
      expect(logger.warn.mock.calls[0]?.[0]).toBe(REQUEST_ABORTED);
    });
  });
});
