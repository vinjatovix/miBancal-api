import type { NextFunction, Request, Response } from 'express';

import { EnsureAuthentication } from '../../../../src/apps/agroApi/middlewares/EnsureAuthentication.js';
import {
  AUTHENTICATION_FAILED,
  AUTHENTICATION_REJECTED
} from '../../../../src/apps/agroApi/middlewares/helpers/index.js';
import { createError } from '../../../../src/shared/errors/index.js';
import {
  ADMITTED,
  buildAuthentication,
  type FakeAuthentication
} from './fixtures/authentication.js';
import { buildFakeRequest } from './fixtures/requestLoggerFakes.js';

type MockLogger = {
  warn: jest.Mock;
  error: jest.Mock;
  info: jest.Mock;
  debug: jest.Mock;
};

describe('EnsureAuthentication.run', () => {
  let res: Response;
  let next: jest.Mock;

  const run = (
    dependencies: FakeAuthentication,
    authorization?: string
  ): Promise<void> =>
    EnsureAuthentication.run(
      dependencies,
      buildFakeRequest({
        path: '/test',
        originalUrl: '/test?token=secret',
        ...(authorization !== undefined && { headers: { authorization } })
      }),
      res,
      next
    );

  beforeEach(() => {
    res = { locals: {} } as Response;
    next = jest.fn();
  });

  it.each([
    ['no header', undefined],
    ['a header that is not a bearer token', 'Basic abc']
  ])('refuses %s without any check', async (_case, authorization) => {
    const dependencies = buildAuthentication();

    await run(dependencies, authorization);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 401, message: 'Invalid token' })
    );
    expect(dependencies.logger.warn).toHaveBeenCalledWith(
      AUTHENTICATION_REJECTED,
      undefined,
      expect.objectContaining({
        reason: 'missing_bearer',
        'http.request.method': 'GET',
        'url.path': '/test',
        'client.address': '127.0.0.1'
      })
    );
    expect(JSON.stringify(dependencies.logger.warn.mock.calls)).not.toContain(
      'secret'
    );
    expect(dependencies.authenticateSession.execute).not.toHaveBeenCalled();
  });

  it.each([
    'invalid_token',
    'token_without_session',
    'session_not_found',
    'session_expired',
    'session_closed',
    'account_not_found'
  ] as const)(
    'answers the same to every refused token and logs %s',
    async (rejection) => {
      const dependencies = buildAuthentication({ rejection });

      await run(dependencies, 'Bearer the-token');

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({ statusCode: 401, message: 'Invalid token' })
      );
      expect(dependencies.logger.warn).toHaveBeenCalledWith(
        AUTHENTICATION_REJECTED,
        undefined,
        expect.objectContaining({ reason: rejection })
      );
      expect(JSON.stringify(dependencies.logger.warn.mock.calls)).not.toContain(
        'the-token'
      );
      expect(res.locals).toEqual({});
    }
  );

  it('leaves the stored user and the session to the route', async () => {
    const dependencies = buildAuthentication();

    await run(dependencies, 'Bearer the-token');

    expect(dependencies.authenticateSession.execute).toHaveBeenCalledWith(
      'the-token'
    );
    expect(res.locals).toEqual(ADMITTED);
    expect(next).toHaveBeenCalledWith();
  });

  it.each([
    ['an unexpected error', new TypeError('The database does not answer')],
    ['an internal error', createError.internal('Unreadable session')]
  ])(
    'passes on and logs %s of the check, and never signs out',
    async (_case, failure) => {
      const dependencies = buildAuthentication();
      dependencies.authenticateSession.execute.mockRejectedValue(failure);

      await run(dependencies, 'Bearer the-token');

      expect(next.mock.calls).toEqual([[failure]]);
      expect(dependencies.logger.error).toHaveBeenCalledWith(
        AUTHENTICATION_FAILED,
        failure,
        expect.objectContaining({ 'url.path': '/test' })
      );
      expect(
        JSON.stringify(dependencies.logger.error.mock.calls)
      ).not.toContain('the-token');
      expect(dependencies.logger.warn).not.toHaveBeenCalled();
      expect(res.locals).toEqual({});
    }
  );
});

describe('EnsureAuthentication.isCatalogMaintainer', () => {
  const logger: MockLogger = {
    warn: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
    debug: jest.fn()
  };

  const makeReq = (): Request =>
    ({
      get: jest.fn().mockReturnValue('req-123'),
      method: 'POST',
      originalUrl: '/api/v1/plants',
      ip: '127.0.0.1',
      headers: {},
      socket: { remoteAddress: '127.0.0.1' }
    }) as unknown as Request;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it.each([
    [['admin']],
    [['collaborator']],
    [['admin', 'collaborator']],
    [['user', 'collaborator']],
    [['user', 'admin']]
  ])('calls next when user holds authorized roles %j', (roles) => {
    const req = makeReq();
    const res = { locals: { user: { roles } } } as unknown as Response;
    const next = jest.fn() as NextFunction;

    EnsureAuthentication.isCatalogMaintainer({ logger }, req, res, next);

    expect(next).toHaveBeenCalledWith();
  });

  it.each([
    [{ roles: ['user'] }, 'insufficient_role'],
    [{ roles: [] }, 'insufficient_role'],
    [{}, 'missing_roles'],
    [undefined, 'missing_roles']
  ])(
    'throws forbidden error when user is %p',
    (userPayload, expectedDenyReason) => {
      const req = makeReq();
      const res = {
        locals: userPayload !== undefined ? { user: userPayload } : {}
      } as unknown as Response;
      const next = jest.fn() as NextFunction;

      expect(() => {
        EnsureAuthentication.isCatalogMaintainer({ logger }, req, res, next);
      }).toThrow('Insufficient permissions');
      expect(logger.warn).toHaveBeenCalledWith(
        'Access denied',
        undefined,
        expect.objectContaining({ reason: expectedDenyReason })
      );
      expect(next).not.toHaveBeenCalled();
    }
  );
});
