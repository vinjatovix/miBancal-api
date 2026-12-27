import type { NextFunction } from 'express';
import httpStatus from 'http-status';

import { updatePasswordRequest } from '../../../../../src/apps/agroApi/controllers/Auth/requestSchemas.js';
import { UpdatePasswordLocalController } from '../../../../../src/apps/agroApi/controllers/Auth/UpdatePasswordLocalController.js';
import type { SessionLocals } from '../../../../../src/apps/agroApi/shared/currentSession.js';
import { UpdatePasswordLocal } from '../../../../../src/Contexts/Auth/application/index.js';
import {
  AuthRepositoryMock,
  EncrypterAdapterMock,
  UserSessionRepositoryMock
} from '../../../../Contexts/Auth/__mocks__/index.js';
import { UserMother } from '../../../../Contexts/Auth/domain/mothers/UserMother.js';
import { UserSessionMother } from '../../../../Contexts/Auth/domain/mothers/UserSessionMother.js';

import {
  buildNext,
  buildRequest,
  buildResponse,
  expectInternalErrorPassedTo,
  runWithValidation
} from '../../shared/fixtures/httpFakes.js';
import { buildUpdatePasswordBody } from './fixtures/authBodies.js';
import { sessionLocalsOf } from './fixtures/sessionLocals.js';

describe('UpdatePasswordLocalController', () => {
  let updatePasswordLocal: UpdatePasswordLocal;
  let controller: UpdatePasswordLocalController;
  let locals: SessionLocals;

  beforeEach(() => {
    const storedUser = UserMother.create();
    const repository = new AuthRepositoryMock({ find: true });
    repository.setSearchByIdResult(storedUser);
    const session = UserSessionMother.of(storedUser);
    locals = sessionLocalsOf(storedUser, session);
    updatePasswordLocal = new UpdatePasswordLocal({
      authRepository: repository,
      userSessionRepository: new UserSessionRepositoryMock().hold(session),
      encrypter: new EncrypterAdapterMock({ login: true })
    });
    controller = new UpdatePasswordLocalController({ updatePasswordLocal });
  });

  it('passes the validated body and the current session to the use case', async () => {
    const runSpy = jest.spyOn(updatePasswordLocal, 'run');
    const body = buildUpdatePasswordBody();
    const req = buildRequest({ body });
    const { res, status } = buildResponse(locals);
    const next = buildNext();

    await expect(
      runWithValidation(updatePasswordRequest, req, res)
    ).resolves.toBeUndefined();
    await controller.run(req, res, next as NextFunction);

    expect(runSpy).toHaveBeenCalledWith(body, {
      userId: locals.user.id,
      sessionId: locals.session.id
    });
    expect(status).toHaveBeenCalledWith(httpStatus.OK);
    expect(next).not.toHaveBeenCalled();
  });

  it('fails with an internal error when the route has no validation step', async () => {
    const next = buildNext();

    await controller.run(
      buildRequest({ body: buildUpdatePasswordBody() }),
      buildResponse(locals).res,
      next as NextFunction
    );

    expectInternalErrorPassedTo(next);
  });
});
