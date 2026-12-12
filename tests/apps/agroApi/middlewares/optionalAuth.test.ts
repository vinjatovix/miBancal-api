import type { Request, Response } from 'express';

import { AUTHENTICATION_REJECTED } from '../../../../src/apps/agroApi/middlewares/helpers/index.js';
import { optionalAuth } from '../../../../src/apps/agroApi/middlewares/optionalAuth.js';
import { HttpError } from '../../../../src/shared/errors/index.js';
import { EncrypterAdapterMock } from '../../../Contexts/Auth/__mocks__/EncrypterAdapterMock.js';
import {
  buildFakeRequest,
  buildRecordingLogger,
  type RecordingLogger
} from './fixtures/requestLoggerFakes.js';

const requestWith = (
  logger: RecordingLogger,
  headers: Record<string, string> = {}
): Request => {
  const dependencies = {
    logger,
    encrypter: new EncrypterAdapterMock({ token: false })
  };

  return Object.assign(
    buildFakeRequest({
      path: '/api/v1/plants',
      originalUrl: '/api/v1/plants?token=secret',
      headers
    }),
    {
      container: {
        resolve: (name: keyof typeof dependencies) => dependencies[name]
      }
    }
  );
};

const response = { locals: {} } as Response;

describe('optionalAuth', () => {
  it.each([
    ['a header that is not a bearer token', 'Basic abc', 'invalid_bearer'],
    ['a bearer token that does not verify', 'Bearer abc', 'invalid_token']
  ])(
    'rejects %s and logs the reason with the request context, never the query',
    async (_case, authorization, reason) => {
      const logger = buildRecordingLogger();
      const next = jest.fn();

      await optionalAuth(
        requestWith(logger, { authorization }),
        response,
        next
      );

      expect(next).toHaveBeenCalledWith(expect.any(HttpError));
      expect(logger.warn).toHaveBeenCalledWith(
        AUTHENTICATION_REJECTED,
        undefined,
        expect.objectContaining({
          reason,
          'url.path': '/api/v1/plants',
          'client.address': '127.0.0.1'
        })
      );
      expect(JSON.stringify(logger.warn.mock.calls)).not.toContain('secret');
    }
  );

  it('lets a request without credentials through without logging', async () => {
    const logger = buildRecordingLogger();
    const next = jest.fn();

    await optionalAuth(requestWith(logger), response, next);

    expect(next).toHaveBeenCalledWith();
    expect(logger.warn).not.toHaveBeenCalled();
  });
});
