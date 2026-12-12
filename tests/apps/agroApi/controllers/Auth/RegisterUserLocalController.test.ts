import type { NextFunction } from 'express';
import httpStatus from 'http-status';

import { RegisterUserLocalController } from '../../../../../src/apps/agroApi/controllers/Auth/RegisterUserLocalController.js';
import { registerRequest } from '../../../../../src/apps/agroApi/controllers/Auth/requestSchemas.js';
import {
  RegisterUserLocal,
  TermsOfUse
} from '../../../../../src/Contexts/Auth/application/index.js';
import {
  AccountNotifierMock,
  AuthRepositoryMock,
  EncrypterAdapterMock
} from '../../../../Contexts/Auth/__mocks__/index.js';
import { CURRENT_TERMS_VERSION } from '../../../../Contexts/Auth/domain/mothers/index.js';
import { OneTimeTokenToolMock } from '../../../../Contexts/shared/__mocks__/OneTimeTokenToolMock.js';
import { UnitOfWorkMock } from '../../../../Contexts/shared/__mocks__/UnitOfWorkMock.js';

import {
  buildNext,
  buildRequest,
  buildResponse,
  expectInternalErrorPassedTo,
  runWithValidation
} from '../../shared/fixtures/httpFakes.js';
import { buildRegisterBody } from './fixtures/authBodies.js';

describe('RegisterUserLocalController', () => {
  let registerUserLocal: RegisterUserLocal;
  let controller: RegisterUserLocalController;

  beforeEach(() => {
    registerUserLocal = new RegisterUserLocal({
      authRepository: new AuthRepositoryMock({ find: false }),
      encrypter: new EncrypterAdapterMock({ login: false }),
      oneTimeToken: new OneTimeTokenToolMock(),
      accountNotifier: new AccountNotifierMock(),
      unitOfWork: new UnitOfWorkMock(),
      termsOfUse: new TermsOfUse({ currentTermsVersion: CURRENT_TERMS_VERSION })
    });
    controller = new RegisterUserLocalController({ registerUserLocal });
  });

  it('passes the validated body to the use case', async () => {
    const runSpy = jest.spyOn(registerUserLocal, 'run');
    const body = buildRegisterBody();
    const req = buildRequest({ body });
    const { res, status, send } = buildResponse();
    const next = buildNext();

    await expect(
      runWithValidation(registerRequest, req, res)
    ).resolves.toBeUndefined();
    await controller.run(req, res, next as NextFunction);

    expect(runSpy).toHaveBeenCalledWith(body);
    expect(status).toHaveBeenCalledWith(httpStatus.ACCEPTED);
    expect(send).toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });

  it('fails with an internal error when the route has no validation step', async () => {
    const next = buildNext();

    await controller.run(
      buildRequest({ body: buildRegisterBody() }),
      buildResponse().res,
      next as NextFunction
    );

    expectInternalErrorPassedTo(next);
  });
});
