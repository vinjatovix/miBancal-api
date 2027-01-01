import type { Server } from 'node:http';
import express, { type Express, type RequestHandler } from 'express';
import request from 'supertest';

import { errorHandler } from '../../../src/apps/agroApi/middlewares/errorHandler.js';
import { createGlobalLimiter } from '../../../src/apps/agroApi/middlewares/rateLimiters.js';
import { mountRequestIntake } from '../../../src/apps/agroApi/requestIntake.js';
import {
  closeServer,
  listenOnLoopback
} from './middlewares/fixtures/loopbackServer.js';
import {
  SECURITY_HEADERS,
  securityHeadersOf
} from './middlewares/fixtures/refusalHeaders.js';
import { buildRecordingLogger } from './middlewares/fixtures/requestLoggerFakes.js';

const SMALL_LIMIT_BYTES = 1024;
const LARGE_LIMIT_BYTES = 4 * SMALL_LIMIT_BYTES;
const BETWEEN_BOTH_LIMITS_BYTES = 2 * SMALL_LIMIT_BYTES;
const ALLOWED_ORIGIN = 'https://garden.example';
const OTHER_ALLOWED_ORIGIN = 'https://orchard.example';
const UNKNOWN_ORIGIN = 'https://stranger.example';
const JSON_TYPE = 'application/json';
const FORM_TYPE = 'application/x-www-form-urlencoded';

const jsonOfAtLeast = (bytes: number): string =>
  JSON.stringify({ notes: 'x'.repeat(bytes) });

const formOfAtLeast = (bytes: number): string => `notes=${'x'.repeat(bytes)}`;

type IntakeSetup = {
  limiter?: RequestHandler;
  jsonBodyLimit?: number;
  formBodyLimit?: number;
};

const limiterOf = (maxRequests: number): RequestHandler =>
  createGlobalLimiter({
    skip: () => false,
    logger: buildRecordingLogger(),
    max: maxRequests
  });

const buildApp = ({
  jsonBodyLimit = SMALL_LIMIT_BYTES,
  formBodyLimit = SMALL_LIMIT_BYTES,
  ...limiting
}: IntakeSetup): Express => {
  const app = express();
  mountRequestIntake(app, {
    allowedOrigins: [ALLOWED_ORIGIN, OTHER_ALLOWED_ORIGIN],
    jsonBodyLimit,
    formBodyLimit,
    refuseSweeper: (_req, _res, next) => next(),
    ...limiting
  });
  app.post('/echo', (_req, res) => {
    res.json({ accepted: true });
  });
  app.use(errorHandler({ logger: buildRecordingLogger() }));

  return app;
};

describe('first steps of a request', () => {
  let server: Server;

  const startWith = async (setup: IntakeSetup): Promise<void> => {
    server = await listenOnLoopback(buildApp(setup));
  };

  const start = (maxRequests: number): Promise<void> =>
    startWith({ limiter: limiterOf(maxRequests) });

  const postJson = (body: string): request.Test =>
    request(server)
      .post('/echo')
      .set('Origin', ALLOWED_ORIGIN)
      .type('json')
      .send(body);

  const sendPreflight = (origin = ALLOWED_ORIGIN): request.Test =>
    request(server)
      .options('/echo')
      .set('Origin', origin)
      .set('Access-Control-Request-Method', 'POST');

  const expectSecurityHeadersOfAnAcceptedRequest = (
    refused: request.Response,
    accepted: request.Response
  ): void => {
    const expected = securityHeadersOf(accepted.headers);

    expect(accepted.status).toBe(200);
    expect(Object.values(expected).filter(Boolean)).toHaveLength(
      SECURITY_HEADERS.length
    );
    expect(securityHeadersOf(refused.headers)).toEqual(expected);
    expect(refused.headers).not.toHaveProperty('x-powered-by');
  };

  afterEach(async () => {
    await closeServer(server);
  });

  it.each([
    { refusal: 'invalid JSON', body: '{"notes":', status: 400 },
    {
      refusal: 'an oversized body',
      body: jsonOfAtLeast(SMALL_LIMIT_BYTES),
      status: 413
    }
  ])(
    'should refuse $refusal with the security headers of an accepted request',
    async ({ body, status }) => {
      await start(10);

      const accepted = await postJson('{}');
      const refused = await postJson(body);

      expect(refused.status).toBe(status);
      expectSecurityHeadersOfAnAcceptedRequest(refused, accepted);
    }
  );

  it('should refuse a request over the limit with the security headers of an accepted request', async () => {
    await start(1);

    const accepted = await postJson('{}');
    const refused = await postJson('{}');

    expect(refused.status).toBe(429);
    expectSecurityHeadersOfAnAcceptedRequest(refused, accepted);
  });

  it.each([
    { fault: 'invalid JSON', headers: {}, body: '{"notes":' },
    {
      fault: 'an oversized body',
      headers: {},
      body: jsonOfAtLeast(SMALL_LIMIT_BYTES)
    },
    {
      fault: 'an unknown compression',
      headers: { 'Content-Encoding': 'unknown' },
      body: '{}'
    }
  ])(
    'should refuse a request over the limit before it reads $fault',
    async ({ headers, body }) => {
      await start(1);

      await postJson('{}');
      const refused = await postJson(body).set(headers);

      expect(refused.status).toBe(429);
    }
  );

  it('should apply the general limit when no other limiter is given', async () => {
    const environment = jest.replaceProperty(
      process.env,
      'NODE_ENV',
      'production'
    );

    try {
      await startWith({});

      const accepted = await postJson('{}');

      expect(accepted.status).toBe(200);
      expect(accepted.headers['ratelimit-policy']).toBe('300;w=900');
    } finally {
      environment.restore();
    }
  });

  it.each([
    {
      larger: 'JSON',
      limits: { jsonBodyLimit: LARGE_LIMIT_BYTES },
      jsonStatus: 200,
      formStatus: 413
    },
    {
      larger: 'form',
      limits: { formBodyLimit: LARGE_LIMIT_BYTES },
      jsonStatus: 413,
      formStatus: 200
    }
  ])(
    'should apply its own size limit to each format when the $larger limit is larger',
    async ({ limits, jsonStatus, formStatus }) => {
      await startWith({ limiter: limiterOf(10), ...limits });

      const json = await request(server)
        .post('/echo')
        .type(JSON_TYPE)
        .send(jsonOfAtLeast(BETWEEN_BOTH_LIMITS_BYTES));
      const form = await request(server)
        .post('/echo')
        .type(FORM_TYPE)
        .send(formOfAtLeast(BETWEEN_BOTH_LIMITS_BYTES));

      expect(json.status).toBe(jsonStatus);
      expect(form.status).toBe(formStatus);
    }
  );

  it('should forbid other pages to show an answer in a frame', async () => {
    await start(1);

    const accepted = await postJson('{}');

    expect(accepted.headers['x-frame-options']).toBe('DENY');
  });

  it('should let the allowed origin read a refusal over the limit', async () => {
    await start(1);

    await postJson('{}');
    const refused = await postJson('{}');

    expect(refused.status).toBe(429);
    expect(refused.headers['access-control-allow-origin']).toBe(ALLOWED_ORIGIN);
  });

  it.each([ALLOWED_ORIGIN, OTHER_ALLOWED_ORIGIN])(
    'should let the allowed origin %s send every method with credentials',
    async (origin) => {
      await start(1);

      const { headers } = await sendPreflight(origin);

      expect(headers['access-control-allow-origin']).toBe(origin);
      expect(headers['access-control-allow-credentials']).toBe('true');
      expect(headers['access-control-allow-methods']?.split(',')).toEqual(
        expect.arrayContaining([
          'GET',
          'HEAD',
          'PUT',
          'PATCH',
          'POST',
          'DELETE'
        ])
      );
    }
  );

  it('should not allow an origin that is not in the list', async () => {
    await start(1);

    const { headers } = await sendPreflight(UNKNOWN_ORIGIN);

    expect(headers).not.toHaveProperty('access-control-allow-origin');
  });

  it('should answer a CORS preflight without the security headers', async () => {
    await start(1);

    const preflight = await sendPreflight();

    expect(preflight.status).toBe(204);
    expect(
      SECURITY_HEADERS.filter((name) => name in preflight.headers)
    ).toEqual([]);
  });

  it('should not name the framework in a CORS preflight', async () => {
    await start(1);

    const preflight = await sendPreflight();

    expect(preflight.status).toBe(204);
    expect(preflight.headers).not.toHaveProperty('x-powered-by');
  });
});
