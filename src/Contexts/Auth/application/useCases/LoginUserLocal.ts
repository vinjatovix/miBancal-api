import { DomainUnauthorizedException } from '../../../shared/domain/errors/index.js';
import {
  buildLogger,
  type EncrypterTool
} from '../../../shared/plugins/index.js';
import type { AuthRepository } from '../../domain/repositories/interfaces/AuthRepository.js';
import type { LoginUserRequest } from '../interfaces/index.js';
import type { SessionOpener } from '../services/SessionOpener.js';

const logger = buildLogger('loginUser');
const INVALID_CREDENTIALS_MESSAGE = 'Invalid credentials';

export type LoginUserLocalDependencies = {
  authRepository: AuthRepository;
  encrypter: EncrypterTool;
  sessionOpener: SessionOpener;
};

export class LoginUserLocal {
  private readonly authRepository: AuthRepository;
  private readonly encrypter: EncrypterTool;
  private readonly sessionOpener: SessionOpener;

  constructor({
    authRepository,
    encrypter,
    sessionOpener
  }: LoginUserLocalDependencies) {
    this.authRepository = authRepository;
    this.encrypter = encrypter;
    this.sessionOpener = sessionOpener;
  }

  async run({ email, password }: LoginUserRequest): Promise<string> {
    const storedUser = await this.authRepository.search(email);
    const localPassword = storedUser?.password;
    // Every path pays one bcrypt comparison, so a missing account or one
    // without a password takes as long as a wrong password.
    if (!storedUser || !localPassword) {
      await this.encrypter.simulateCompare(password);
      throw new DomainUnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
    }

    const success = await this.encrypter.compare(password, localPassword.value);
    if (!success) {
      throw new DomainUnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
    }

    // After the password check, so an unvalidated account costs and answers
    // the same as a wrong password.
    if (!storedUser.canStartSession()) {
      throw new DomainUnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
    }

    const token = await this.sessionOpener.open(storedUser);

    logger.info('User logged in', {
      userId: storedUser.id,
      provider: 'local'
    });
    return token;
  }
}
