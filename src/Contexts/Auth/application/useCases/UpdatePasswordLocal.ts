import {
  DomainConflictException,
  DomainUnauthorizedException,
  InvalidArgumentException
} from '../../../shared/domain/errors/index.js';
import {
  buildLogger,
  type EncrypterTool
} from '../../../shared/plugins/index.js';
import type { User } from '../../domain/entities/User.js';
import type { UserSession } from '../../domain/entities/UserSession.js';
import { InvalidSessionException } from '../../domain/errors/index.js';
import type { AuthRepository } from '../../domain/repositories/interfaces/AuthRepository.js';
import type { UserSessionRepository } from '../../domain/repositories/interfaces/UserSessionRepository.js';
import { createUserSessionId } from '../../domain/UserSessionId.js';
import {
  PasswordHash,
  PlainPassword
} from '../../domain/value-objects/index.js';
import type {
  CurrentSession,
  UpdatePasswordRequest
} from '../interfaces/index.js';
import {
  CONCURRENT_CHANGE_MESSAGE,
  PASSWORDS_DO_NOT_MATCH_MESSAGE
} from '../messages.js';
import { logSessionsClosed } from '../services/logSessionsClosed.js';

const logger = buildLogger('updatePassword');
const INVALID_CREDENTIALS_MESSAGE = 'Invalid credentials';
const PASSWORD_MUST_DIFFER_FROM_OLD_MESSAGE =
  'New password must be different from old password';

export type UpdatePasswordLocalDependencies = {
  authRepository: AuthRepository;
  userSessionRepository: UserSessionRepository;
  encrypter: EncrypterTool;
};

export class UpdatePasswordLocal {
  private readonly authRepository: AuthRepository;
  private readonly userSessionRepository: UserSessionRepository;
  private readonly encrypter: EncrypterTool;

  constructor({
    authRepository,
    userSessionRepository,
    encrypter
  }: UpdatePasswordLocalDependencies) {
    this.authRepository = authRepository;
    this.userSessionRepository = userSessionRepository;
    this.encrypter = encrypter;
  }

  async run(
    { password, repeatPassword, oldPassword }: UpdatePasswordRequest,
    currentSession: CurrentSession
  ): Promise<void> {
    // Password rule before any lookup: a weak password is always a 400.
    const newPassword = new PlainPassword(password);
    const { storedUser, session } = await this.searchAccountOf(currentSession);
    await this.ensureMayChange(storedUser, {
      password,
      repeatPassword,
      oldPassword
    });

    const encryptedPassword = new PasswordHash(
      await this.encrypter.hash(newPassword.value)
    );
    const before = storedUser.toPrimitives();
    storedUser.changePassword(encryptedPassword, session, new Date());

    const outcome = await this.authRepository.update(
      before,
      storedUser.toPrimitives()
    );
    if (outcome === 'stale') {
      throw new DomainConflictException(CONCURRENT_CHANGE_MESSAGE);
    }

    logger.info('Password updated', {
      userId: storedUser.id
    });
    logSessionsClosed(logger, storedUser.id, 'passwordChange');
  }

  private async searchAccountOf({
    userId,
    sessionId
  }: CurrentSession): Promise<{ storedUser: User; session: UserSession }> {
    const storedUser = await this.authRepository.searchById(userId);
    const session = await this.userSessionRepository.searchById(
      createUserSessionId(sessionId)
    );
    if (!storedUser || !session || !storedUser.admitsSession(session)) {
      throw new InvalidSessionException();
    }

    return { storedUser, session };
  }

  private async ensureMayChange(
    storedUser: User,
    request: UpdatePasswordRequest
  ): Promise<void> {
    if (!storedUser.password) {
      throw new DomainUnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
    }

    await this.ensureOldPasswordMatches(
      request.oldPassword,
      storedUser.password.value
    );
    this.ensurePasswordConfirmationMatches(
      request.password,
      request.repeatPassword
    );
    this.ensurePasswordDiffersFromOld(request.password, request.oldPassword);
  }

  private async ensureOldPasswordMatches(
    oldPassword: string,
    storedPasswordHash: string
  ): Promise<void> {
    const success = await this.encrypter.compare(
      oldPassword,
      storedPasswordHash
    );
    if (!success) {
      throw new DomainUnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
    }
  }

  private ensurePasswordConfirmationMatches(
    password: string,
    repeatPassword: string
  ): void {
    if (password !== repeatPassword) {
      throw new InvalidArgumentException(PASSWORDS_DO_NOT_MATCH_MESSAGE);
    }
  }

  private ensurePasswordDiffersFromOld(
    password: string,
    oldPassword: string
  ): void {
    if (password === oldPassword) {
      throw new InvalidArgumentException(PASSWORD_MUST_DIFFER_FROM_OLD_MESSAGE);
    }
  }
}
