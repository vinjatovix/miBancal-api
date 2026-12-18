import {
  createReportedWindowGate,
  rateLimitEntryFields
} from '../../../../../src/apps/agroApi/middlewares/helpers/index.js';
import { buildFakeRequest } from '../fixtures/requestLoggerFakes.js';

const RATE_LIMITER = 'agro.rate_limiter';
const METHOD = 'http.request.method';
const ROUTE = 'http.route';
const PATH = 'url.path';
const CLIENT_ADDRESS = 'client.address';
const REQUEST_ID = 'request.id';
const USER_AGENT = 'user_agent.original';
const CLOUDFLARE_WORKER = 'cloudflare.worker';

const WINDOW_END_MS = 60_000;
const LATER_WINDOW_END_MS = 120_000;
const DURING_WINDOW_MS = 1_000;
const AFTER_WINDOW_MS = 90_000;

describe('reported window gate', () => {
  it('should report the first window of a key', () => {
    const isUnreportedWindow = createReportedWindowGate();

    expect(
      isUnreportedWindow('client-a', WINDOW_END_MS, DURING_WINDOW_MS)
    ).toBe(true);
  });

  it('should not report the same window of a key twice', () => {
    const isUnreportedWindow = createReportedWindowGate();
    isUnreportedWindow('client-a', WINDOW_END_MS, DURING_WINDOW_MS);

    expect(
      isUnreportedWindow('client-a', WINDOW_END_MS, DURING_WINDOW_MS)
    ).toBe(false);
  });

  it('should report a later window of the same key', () => {
    const isUnreportedWindow = createReportedWindowGate();
    isUnreportedWindow('client-a', WINDOW_END_MS, DURING_WINDOW_MS);

    expect(
      isUnreportedWindow('client-a', LATER_WINDOW_END_MS, AFTER_WINDOW_MS)
    ).toBe(true);
  });

  it('should report each key on its own', () => {
    const isUnreportedWindow = createReportedWindowGate();
    isUnreportedWindow('client-a', WINDOW_END_MS, DURING_WINDOW_MS);

    expect(
      isUnreportedWindow('client-b', WINDOW_END_MS, DURING_WINDOW_MS)
    ).toBe(true);
  });

  it('should forget the windows that ended once it records another one', () => {
    const isUnreportedWindow = createReportedWindowGate();
    isUnreportedWindow('client-a', WINDOW_END_MS, DURING_WINDOW_MS);
    isUnreportedWindow('client-b', LATER_WINDOW_END_MS, AFTER_WINDOW_MS);

    expect(isUnreportedWindow('client-a', WINDOW_END_MS, AFTER_WINDOW_MS)).toBe(
      true
    );
  });

  it('should keep the windows still open when it records another one', () => {
    const isUnreportedWindow = createReportedWindowGate();
    isUnreportedWindow('client-a', LATER_WINDOW_END_MS, DURING_WINDOW_MS);
    isUnreportedWindow('client-b', LATER_WINDOW_END_MS, AFTER_WINDOW_MS);

    expect(
      isUnreportedWindow('client-a', LATER_WINDOW_END_MS, AFTER_WINDOW_MS)
    ).toBe(false);
  });
});

describe('rate limit entry fields', () => {
  const request = buildFakeRequest({
    method: 'POST',
    path: '/api/v1/auth/login',
    originalUrl: '/api/v1/auth/login?next=%2F',
    routePath: '/api/v1/auth/login',
    ip: '203.0.113.7',
    headers: {
      'x-request-id': 'qs-1',
      'user-agent': 'scanner/1.0',
      'cf-worker': 'example.workers.dev'
    }
  });

  it('should carry the limiter name, the request fields and the client headers', () => {
    expect(
      rateLimitEntryFields({ req: request, limiter: 'authentication' })
    ).toEqual({
      [RATE_LIMITER]: 'authentication',
      [METHOD]: 'POST',
      [ROUTE]: '/api/v1/auth/login',
      [PATH]: '/api/v1/auth/login',
      [CLIENT_ADDRESS]: '203.0.113.7',
      [REQUEST_ID]: 'qs-1',
      [USER_AGENT]: 'scanner/1.0',
      [CLOUDFLARE_WORKER]: 'example.workers.dev'
    });
  });

  it('should name the user when one is given', () => {
    expect(
      rateLimitEntryFields({ req: request, limiter: 'user', userId: 'user-1' })
    ).toEqual(expect.objectContaining({ userId: 'user-1' }));
  });

  it('should name no user when none is given', () => {
    expect(
      Object.keys(rateLimitEntryFields({ req: request, limiter: 'user' }))
    ).not.toContain('userId');
  });
});
