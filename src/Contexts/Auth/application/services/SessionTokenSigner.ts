import { DomainUnauthorizedException } from '../../../shared/domain/errors/index.js';
import type { EncrypterTool } from '../../../shared/plugins/index.js';
import type { User } from '../../domain/entities/User.js';
import type { UserSessionId } from '../../domain/UserSessionId.js';

const TOKEN_GENERATION_ERROR_MESSAGE =
  'Failed to generate authentication token';

export type SignedSession = {
  readonly id: UserSessionId;
  readonly expiresAt: Date;
};

export type SessionTokenSignerDependencies = {
  encrypter: EncrypterTool;
};

/**
 * Signs the token that names a session. Its identity and its roles are for the
 * client only: every request is decided with the stored ones.
 */
export class SessionTokenSigner {
  private readonly encrypter: EncrypterTool;

  constructor({ encrypter }: SessionTokenSignerDependencies) {
    this.encrypter = encrypter;
  }

  async sign(user: User, session: SignedSession): Promise<string> {
    const token = await this.encrypter.signToken(
      {
        sid: session.id,
        id: user.id,
        email: user.email.value,
        username: user.username.value,
        roles: user.roles.toPrimitives()
      },
      session.expiresAt
    );

    if (!token) {
      throw new DomainUnauthorizedException(TOKEN_GENERATION_ERROR_MESSAGE);
    }

    return token;
  }
}
