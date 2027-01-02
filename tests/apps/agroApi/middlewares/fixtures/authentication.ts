import type { Mock } from 'vitest';

import type { AuthenticationDependencies } from '../../../../../src/apps/agroApi/middlewares/helpers/index.js';
import type { SessionAuthentication } from '../../../../../src/Contexts/Auth/application/index.js';
import { UserSessionMother } from '../../../../Contexts/Auth/domain/mothers/UserSessionMother.js';
import {
  buildRecordingLogger,
  type RecordingLogger
} from './requestLoggerFakes.js';

const session = UserSessionMother.create();

export const ADMITTED = {
  user: {
    id: session.userId,
    email: 'grower@seeded.com',
    username: 'grower',
    roles: ['user']
  },
  session: { id: session.id, tokenExpiresAt: session.expiresAt }
} satisfies SessionAuthentication;

export type FakeAuthentication = AuthenticationDependencies & {
  logger: RecordingLogger;
  authenticateSession: {
    execute: Mock<(...args: [string]) => Promise<SessionAuthentication>>;
  };
};

/** The middleware dependencies, with a check that answers `result`. */
export const buildAuthentication = (
  result: SessionAuthentication = ADMITTED
): FakeAuthentication => ({
  logger: buildRecordingLogger(),
  authenticateSession: {
    execute: vi
      .fn<(...args: [string]) => Promise<SessionAuthentication>>()
      .mockResolvedValue(result)
  }
});

export const containerOf = (
  dependencies: FakeAuthentication
): { resolve: (name: keyof FakeAuthentication) => unknown } => ({
  resolve: (name) => dependencies[name]
});
