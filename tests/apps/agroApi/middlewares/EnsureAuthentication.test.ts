import type { Request, Response, NextFunction } from 'express';
import { EnsureAuthentication } from '../../../../src/apps/agroApi/middlewares/EnsureAuthentication.js';
import type { EncrypterTool } from '../../../../src/Contexts/shared/plugins/EncrypterTool.js';

type MockLogger = {
  warn: jest.Mock;
  error: jest.Mock;
  info: jest.Mock;
  debug: jest.Mock;
};

describe('EnsureAuthentication.run', () => {
  const logger: MockLogger = {
    warn: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
    debug: jest.fn()
  };

  const verifyToken: jest.MockedFunction<EncrypterTool['verifyToken']> =
    jest.fn();

  const encrypter: jest.Mocked<EncrypterTool> = {
    hash: jest.fn(),
    compare: jest.fn(),
    simulateCompare: jest.fn(),
    generateToken: jest.fn(),
    verifyToken,
    refreshToken: jest.fn()
  };

  const res = {
    locals: {}
  } as Response;

  const next = jest.fn() as NextFunction;

  const makeReq = (auth?: string, originalUrl = '/test'): Request =>
    ({
      headers: {
        authorization: auth,
        'x-forwarded-for': '203.0.113.9'
      },
      get: jest.fn(),
      method: 'GET',
      baseUrl: '',
      originalUrl,
      ip: '127.0.0.1',
      socket: { remoteAddress: '127.0.0.1' }
    }) as unknown as Request;

  beforeEach(() => {
    jest.clearAllMocks();
    (res.locals as Record<string, unknown>) = {};
  });
  beforeEach(() => {
    jest.clearAllMocks();
    (res.locals as Record<string, unknown>) = {};
  });

  it('should fail when no token', async () => {
    const req = makeReq();

    await EnsureAuthentication.run({ logger, encrypter }, req, res, next);

    expect(logger.warn).toHaveBeenCalled();
    expect(next).toHaveBeenCalled();
  });

  it('should log a rejection with its reason and request context, never the query', async () => {
    const req = makeReq(undefined, '/test?token=secret');

    await EnsureAuthentication.run({ logger, encrypter }, req, res, next);

    expect(logger.warn).toHaveBeenCalledWith(
      'Authentication rejected',
      undefined,
      expect.objectContaining({
        reason: 'missing_bearer',
        'http.request.method': 'GET',
        'url.path': '/test',
        'client.address': '127.0.0.1'
      })
    );
    expect(JSON.stringify(logger.warn.mock.calls)).not.toContain('secret');
  });

  it('should fail when token is invalid', async () => {
    const req = makeReq('Bearer token');

    encrypter.verifyToken.mockResolvedValue(null);

    await EnsureAuthentication.run({ logger, encrypter }, req, res, next);

    expect(verifyToken).toHaveBeenCalledWith('token');
    expect(logger.warn).toHaveBeenCalled();
    expect(next).toHaveBeenCalled();
  });

  it('should authenticate user and set res.locals', async () => {
    const req = makeReq('Bearer valid-token');

    encrypter.verifyToken.mockResolvedValue({
      id: 'user-1',
      roles: ['user']
    });

    await EnsureAuthentication.run({ logger, encrypter }, req, res, next);

    expect(res.locals.user).toEqual(
      expect.objectContaining({
        id: 'user-1',
        roles: ['user'],
        token: 'valid-token'
      })
    );

    expect(next).toHaveBeenCalledWith();
  });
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
