import type { NextFunction } from 'express';
import httpStatus from 'http-status';

import { RequestAccountDeletionController } from '../../../../../src/apps/agroApi/controllers/Users/RequestAccountDeletionController.js';
import type { UserSessionInfo } from '../../../../../src/Contexts/Auth/application/index.js';
import { RequestAccountDeletion } from '../../../../../src/Contexts/Auth/application/useCases/index.js';
import type { AppLogger } from '../../../../../src/Contexts/shared/plugins/logger.plugin.js';
import { AuthRepositoryMock } from '../../../../Contexts/Auth/__mocks__/index.js';
import {
  buildNext,
  buildRequest,
  buildResponse
} from '../../shared/fixtures/httpFakes.js';

const silentLogger: AppLogger = {
  debug: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn()
};

describe('RequestAccountDeletionController', () => {
  const sessionUser: UserSessionInfo = {
    id: '11111111-1111-4111-8111-111111111111',
    username: 'gardener',
    email: 'gardener@example.com',
    roles: ['user']
  };

  let requestAccountDeletion: RequestAccountDeletion;
  let controller: RequestAccountDeletionController;

  beforeEach(() => {
    requestAccountDeletion = new RequestAccountDeletion({
      authRepository: new AuthRepositoryMock(),
      clock: () => new Date(),
      logger: silentLogger
    });
    controller = new RequestAccountDeletionController({
      requestAccountDeletion
    });
  });

  it('asks the deletion of the session account and answers 202 Accepted with no body', async () => {
    const executeSpy = jest
      .spyOn(requestAccountDeletion, 'execute')
      .mockResolvedValue(undefined);
    const { res, status, send, set } = buildResponse({ user: sessionUser });
    const next = buildNext();

    await controller.run(buildRequest(), res, next as NextFunction);

    expect(executeSpy).toHaveBeenCalledWith({ userId: sessionUser.id });
    expect(status).toHaveBeenCalledWith(httpStatus.ACCEPTED);
    expect(send).toHaveBeenCalledWith();
    expect(set).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });

  it('forwards a failure of the use case to the error handler', async () => {
    const failure = new TypeError('storage unavailable');
    jest.spyOn(requestAccountDeletion, 'execute').mockRejectedValue(failure);
    const { res, status } = buildResponse({ user: sessionUser });
    const next = buildNext();

    await controller.run(buildRequest(), res, next as NextFunction);

    expect(next).toHaveBeenCalledWith(failure);
    expect(status).not.toHaveBeenCalled();
  });
});
