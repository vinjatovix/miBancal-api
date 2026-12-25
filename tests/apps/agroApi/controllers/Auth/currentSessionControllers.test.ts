import type { NextFunction } from 'express';
import httpStatus from 'http-status';

import {
  RefreshTokenController,
  SignOutAllController,
  SignOutController
} from '../../../../../src/apps/agroApi/controllers/Auth/index.js';
import type {
  RefreshToken,
  SignOut,
  SignOutAll
} from '../../../../../src/Contexts/Auth/application/index.js';
import { UserMother } from '../../../../Contexts/Auth/domain/mothers/UserMother.js';
import { UserSessionMother } from '../../../../Contexts/Auth/domain/mothers/UserSessionMother.js';
import {
  buildNext,
  buildRequest,
  buildResponse
} from '../../shared/fixtures/httpFakes.js';
import { sessionLocalsOf } from './fixtures/sessionLocals.js';

const user = UserMother.active();
const session = UserSessionMother.of(user);

const fakeUseCase = () => ({ execute: jest.fn().mockResolvedValue(undefined) });

describe('Controllers of the current session', () => {
  it('renews the session of the request with the expiry of its token', async () => {
    const run = jest.fn().mockResolvedValue('renewed-token');
    const controller = new RefreshTokenController({
      refreshToken: { run } as unknown as RefreshToken
    });
    const { res, json } = buildResponse(sessionLocalsOf(user, session));

    await controller.run(buildRequest(), res, buildNext() as NextFunction);

    expect(run).toHaveBeenCalledWith({
      userId: user.id,
      sessionId: session.id,
      tokenExpiresAt: session.expiresAt
    });
    expect(json).toHaveBeenCalledWith({ token: 'renewed-token' });
  });

  const signOut = fakeUseCase();
  const signOutAll = fakeUseCase();

  it.each([
    [
      'the session of the request',
      new SignOutController({ signOut: signOut as unknown as SignOut }),
      signOut,
      { userId: user.id, sessionId: session.id }
    ],
    [
      'every session of the account',
      new SignOutAllController({
        signOutAll: signOutAll as unknown as SignOutAll
      }),
      signOutAll,
      { userId: user.id }
    ]
  ])(
    'closes %s and answers 204 with no body',
    async (_case, controller, { execute }, expected) => {
      const { res, status, send } = buildResponse(
        sessionLocalsOf(user, session)
      );
      const next = buildNext();

      await controller.run(buildRequest(), res, next as NextFunction);

      expect(execute).toHaveBeenCalledWith(expected);
      expect(status).toHaveBeenCalledWith(httpStatus.NO_CONTENT);
      expect(send).toHaveBeenCalledWith();
      expect(next).not.toHaveBeenCalled();
    }
  );

  it.each([
    [
      'the sign-out of this device',
      new SignOutController({ signOut: signOut as unknown as SignOut }),
      signOut
    ],
    [
      'the sign-out of all devices',
      new SignOutAllController({
        signOutAll: signOutAll as unknown as SignOutAll
      }),
      signOutAll
    ]
  ])('passes on the refusal of %s', async (_case, controller, { execute }) => {
    const refusal = new TypeError('Refused');
    execute.mockRejectedValueOnce(refusal);
    const next = buildNext();

    await controller.run(
      buildRequest(),
      buildResponse(sessionLocalsOf(user, session)).res,
      next as NextFunction
    );

    expect(next).toHaveBeenCalledWith(refusal);
  });
});
