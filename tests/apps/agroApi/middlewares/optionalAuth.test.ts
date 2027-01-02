import type { Request, Response } from 'express';
import type { Mock } from 'vitest';

import {
  AUTHENTICATION_FAILED,
  AUTHENTICATION_REJECTED
} from '../../../../src/apps/agroApi/middlewares/helpers/index.js';
import { optionalAuth } from '../../../../src/apps/agroApi/middlewares/optionalAuth.js';
import {
  ADMITTED,
  buildAuthentication,
  containerOf,
  type FakeAuthentication
} from './fixtures/authentication.js';
import { buildFakeRequest } from './fixtures/requestLoggerFakes.js';

const requestWith = (
  dependencies: FakeAuthentication,
  headers: Record<string, string> = {}
): Request =>
  Object.assign(
    buildFakeRequest({
      path: '/api/v1/plants',
      originalUrl: '/api/v1/plants?token=secret',
      headers
    }),
    { container: containerOf(dependencies) }
  );

describe('optionalAuth', () => {
  let res: Response;
  let next: Mock;

  beforeEach(() => {
    res = { locals: {} } as Response;
    next = vi.fn();
  });

  it.each([
    ['a header that is not a bearer token', 'Basic abc', 'invalid_bearer'],
    ['the token of a closed session', 'Bearer abc', 'session_closed']
  ])(
    'refuses %s and logs the reason with the request context, never the query',
    async (_case, authorization, reason) => {
      const dependencies = buildAuthentication({ rejection: 'session_closed' });

      await optionalAuth(
        requestWith(dependencies, { authorization }),
        res,
        next
      );

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({ statusCode: 401, message: 'Invalid token' })
      );
      const { warn } = dependencies.logger;
      expect(warn).toHaveBeenCalledWith(
        AUTHENTICATION_REJECTED,
        undefined,
        expect.objectContaining({
          reason,
          'url.path': '/api/v1/plants',
          'client.address': '127.0.0.1'
        })
      );
      expect(JSON.stringify(warn.mock.calls)).not.toContain('secret');
    }
  );

  it('lets a request without credentials through without any check', async () => {
    const dependencies = buildAuthentication();

    await optionalAuth(requestWith(dependencies), res, next);

    expect(next).toHaveBeenCalledWith();
    expect(res.locals).toEqual({});
    expect(dependencies.authenticateSession.execute).not.toHaveBeenCalled();
    expect(dependencies.logger.warn).not.toHaveBeenCalled();
  });

  it('leaves the stored user and the session to the route', async () => {
    await optionalAuth(
      requestWith(buildAuthentication(), { authorization: 'Bearer abc' }),
      res,
      next
    );

    expect(res.locals).toEqual(ADMITTED);
    expect(next).toHaveBeenCalledWith();
  });

  it('passes on and logs a failure of the check, without serving the request', async () => {
    const dependencies = buildAuthentication();
    const failure = new TypeError('The database does not answer');
    dependencies.authenticateSession.execute.mockRejectedValue(failure);

    await optionalAuth(
      requestWith(dependencies, { authorization: 'Bearer abc' }),
      res,
      next
    );

    expect(next.mock.calls).toEqual([[failure]]);
    expect(dependencies.logger.error).toHaveBeenCalledWith(
      AUTHENTICATION_FAILED,
      failure,
      expect.objectContaining({ 'url.path': '/api/v1/plants' })
    );
  });
});
