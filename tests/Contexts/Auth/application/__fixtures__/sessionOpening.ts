import {
  SessionOpener,
  SessionTokenSigner
} from '../../../../../src/Contexts/Auth/application/services/index.js';
import type { UserSessionRepository } from '../../../../../src/Contexts/Auth/domain/repositories/interfaces/UserSessionRepository.js';
import type { EncrypterTool } from '../../../../../src/Contexts/shared/plugins/index.js';
import { EncrypterAdapterMock } from '../../__mocks__/EncrypterAdapterMock.js';
import { UserSessionRepositoryMock } from '../../__mocks__/UserSessionRepositoryMock.js';
import { SESSION_LIFETIME_MS } from '../../domain/mothers/UserSessionMother.js';

/** The real opener and signer over the given storage, encrypter and clock. */
export const sessionOpenerWith = ({
  encrypter = new EncrypterAdapterMock(),
  userSessionRepository = new UserSessionRepositoryMock(),
  sessionClock = (): Date => new Date()
}: {
  encrypter?: EncrypterTool;
  userSessionRepository?: UserSessionRepository;
  sessionClock?: () => Date;
} = {}): SessionOpener =>
  new SessionOpener({
    userSessionRepository,
    sessionTokenSigner: new SessionTokenSigner({ encrypter }),
    sessionClock,
    sessionLifetimeMs: SESSION_LIFETIME_MS
  });
