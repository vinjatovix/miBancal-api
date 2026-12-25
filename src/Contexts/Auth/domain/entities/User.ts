import { AggregateRoot } from '../../../shared/domain/entities/AggregateRoot.js';
import {
  DomainUnauthorizedException,
  InvalidArgumentException
} from '../../../shared/domain/errors/index.js';
import type { Serializable } from '../../../shared/domain/interfaces/Serializable.js';
import type { MetadataPrimitives } from '../../../shared/domain/MetadataPrimitives.js';
import {
  type WriteOutcome,
  versionAfter
} from '../../../shared/domain/repositories/WriteOutcome.js';
import { Email, Metadata } from '../../../shared/domain/valueObject/index.js';
import {
  InvalidEmailTokenException,
  InvalidSessionException
} from '../errors/index.js';
import { createUserId, type UserId } from '../UserId.js';
import {
  BASE_ROLE,
  EmailToken,
  type ManageableRole,
  PASSWORD_RESET_THROTTLE_WINDOW_MS,
  PASSWORD_RESET_TOKEN_TTL_MS,
  PasswordHash,
  SessionGeneration,
  type SessionOfGeneration,
  TermsAcceptance,
  UserAuthMethod,
  Username,
  type UserRole,
  UserRoles
} from '../value-objects/index.js';
import type {
  EmailTokenPrimitives,
  SessionGenerationPrimitives,
  TermsAcceptancePrimitives,
  UserAuthMethodPrimitives
} from '../value-objects/types/index.js';
import type { UserPrimitives } from './types/UserPrimitives.js';

const INVALID_CREDENTIALS_MESSAGE = 'Invalid credentials';

/**
 * What linking a provider did to the account: nothing (`alreadyLinked`),
 * secured an unvalidated account by dropping its password
 * (`securedPendingAccount`), or added the provider to a validated account
 * that keeps its password (`linkedToActiveAccount`).
 */
export type ProviderLinkOutcome =
  'alreadyLinked' | 'securedPendingAccount' | 'linkedToActiveAccount';

export type RoleChange = {
  readonly added: readonly UserRole[];
  readonly removed: readonly UserRole[];
};

type UserState = {
  email: Email;
  username: Username;
  password?: PasswordHash;
  emailValidated: boolean;
  authMethods: UserAuthMethod[];
  emailTokens: EmailToken[];
  roles: UserRoles;
  metadata: Metadata;
  termsAcceptance?: TermsAcceptance;
  deletionRequestedAt?: Date;
  sessionGeneration: SessionGeneration;
  version: number;
};

/**
 * PENDING while the email is not validated, ACTIVE once it is, PENDING ERASURE
 * once the owner asks for the deletion (no way back). A `local` method exists
 * if and only if `password` exists; at most one email token per purpose;
 * ACTIVE accounts carry no activation token.
 */
export class User
  extends AggregateRoot<UserId>
  implements Serializable<UserPrimitives>
{
  private state: Readonly<UserState>;

  constructor({
    id,
    email,
    username,
    password,
    emailValidated,
    authMethods,
    emailTokens,
    roles,
    metadata,
    termsAcceptance,
    deletionRequestedAt,
    sessionGeneration,
    version
  }: {
    id: UserId;
    email: Email;
    username: Username;
    password?: PasswordHash;
    emailValidated: boolean;
    authMethods?: UserAuthMethod[];
    emailTokens?: EmailToken[];
    roles: UserRoles;
    metadata: Metadata;
    termsAcceptance?: TermsAcceptance | undefined;
    deletionRequestedAt?: Date | undefined;
    sessionGeneration?: SessionGeneration | undefined;
    version?: number | undefined;
  }) {
    super(id);
    const normalizedAuthMethods = User.normalizeAuthMethods({
      ...(authMethods !== undefined && { authMethods }),
      ...(password !== undefined && { password }),
      linkedAt: metadata.createdAt ?? metadata.updatedAt
    });
    const localPassword =
      password ??
      normalizedAuthMethods.find((method) => method.isLocal())?.password;
    const tokens = emailTokens ? [...emailTokens] : [];
    User.ensureOneTokenPerPurpose(tokens);

    this.state = Object.freeze(
      User.buildInitialState({
        email,
        username,
        localPassword,
        emailValidated,
        authMethods: normalizedAuthMethods,
        tokens,
        roles,
        metadata,
        termsAcceptance,
        deletionRequestedAt,
        sessionGeneration,
        version
      })
    );
  }

  private static buildInitialState({
    email,
    username,
    localPassword,
    emailValidated,
    authMethods,
    tokens,
    roles,
    metadata,
    termsAcceptance,
    deletionRequestedAt,
    sessionGeneration,
    version
  }: {
    email: Email;
    username: Username;
    localPassword?: PasswordHash | undefined;
    emailValidated: boolean;
    authMethods: UserAuthMethod[];
    tokens: EmailToken[];
    roles: UserRoles;
    metadata: Metadata;
    termsAcceptance?: TermsAcceptance | undefined;
    deletionRequestedAt?: Date | undefined;
    sessionGeneration?: SessionGeneration | undefined;
    version?: number | undefined;
  }): UserState {
    const state: UserState = {
      email,
      username,
      emailValidated,
      authMethods,
      emailTokens: tokens,
      roles,
      metadata,
      sessionGeneration: sessionGeneration ?? SessionGeneration.initial(),
      version: version ?? 0
    };
    if (localPassword !== undefined) state.password = localPassword;
    if (termsAcceptance !== undefined) state.termsAcceptance = termsAcceptance;
    if (deletionRequestedAt !== undefined) {
      state.deletionRequestedAt = deletionRequestedAt;
    }
    return state;
  }

  /**
   * A new PENDING account with its local password, one activation token and
   * the terms version accepted at its creation.
   */
  static register({
    id,
    email,
    username,
    password,
    activationToken,
    termsVersion,
    at
  }: {
    id: UserId;
    email: Email;
    username: Username;
    password: PasswordHash;
    activationToken: EmailToken;
    termsVersion: string;
    at: Date;
  }): User {
    if (activationToken.purpose !== 'activation') {
      throw new InvalidArgumentException(
        '<User> registration requires an activation token'
      );
    }

    return new User({
      id,
      email,
      username,
      password,
      emailValidated: false,
      authMethods: [UserAuthMethod.local(password, at)],
      emailTokens: [activationToken],
      roles: new UserRoles(['user']),
      metadata: Metadata.create(username.value, at),
      termsAcceptance: new TermsAcceptance({
        version: termsVersion,
        acceptedAt: at
      })
    });
  }

  /**
   * A new account created by signing in with an external provider: its email
   * is validated by the provider, it has no password and no email tokens, and
   * it holds the terms version accepted at its creation.
   */
  static registerWithProvider({
    id,
    email,
    username,
    method,
    termsVersion,
    at
  }: {
    id: UserId;
    email: Email;
    username: Username;
    method: UserAuthMethod;
    termsVersion: string;
    at: Date;
  }): User {
    if (method.provider === 'local') {
      throw new InvalidArgumentException(
        '<User> provider registration requires a non-local method'
      );
    }

    return new User({
      id,
      email,
      username,
      emailValidated: true,
      authMethods: [method],
      roles: new UserRoles(['user']),
      metadata: Metadata.create(username.value, at),
      termsAcceptance: new TermsAcceptance({
        version: termsVersion,
        acceptedAt: at
      })
    });
  }

  static fromPrimitives({
    id,
    email,
    username,
    password,
    emailValidated,
    authMethods,
    emailTokens,
    roles,
    metadata,
    termsAcceptance,
    deletionRequestedAt,
    sessionGeneration,
    version
  }: {
    id: string;
    email: string;
    username: string;
    password?: string;
    emailValidated: boolean;
    authMethods?: UserAuthMethodPrimitives[];
    emailTokens?: EmailTokenPrimitives[];
    roles: string[];
    metadata: MetadataPrimitives;
    termsAcceptance?: TermsAcceptancePrimitives | undefined;
    deletionRequestedAt?: Date | undefined;
    sessionGeneration?: SessionGenerationPrimitives | undefined;
    version?: number | undefined;
  }): User {
    return new User({
      id: createUserId(id),
      email: new Email(email),
      username: new Username(username),
      ...(password !== undefined && { password: new PasswordHash(password) }),
      emailValidated,
      ...(authMethods !== undefined && {
        authMethods: authMethods.map((method) =>
          UserAuthMethod.fromPrimitives(method)
        )
      }),
      ...(emailTokens !== undefined && {
        emailTokens: emailTokens.map((token) =>
          EmailToken.fromPrimitives(token)
        )
      }),
      roles: new UserRoles(roles),
      metadata: Metadata.fromPrimitives(metadata),
      ...(termsAcceptance !== undefined && {
        termsAcceptance: TermsAcceptance.fromPrimitives(termsAcceptance)
      }),
      ...(deletionRequestedAt !== undefined && {
        deletionRequestedAt: new Date(deletionRequestedAt)
      }),
      ...(sessionGeneration !== undefined && {
        sessionGeneration: SessionGeneration.fromPrimitives(sessionGeneration)
      }),
      // A stored document without a version is read as 0.
      version: version ?? 0
    });
  }

  get email(): Email {
    return this.state.email;
  }

  get username(): Username {
    return this.state.username;
  }

  get password(): PasswordHash | undefined {
    return this.state.password;
  }

  get emailValidated(): boolean {
    return this.state.emailValidated;
  }

  get authMethods(): readonly UserAuthMethod[] {
    return this.state.authMethods;
  }

  get emailTokens(): readonly EmailToken[] {
    return this.state.emailTokens;
  }

  get roles(): UserRoles {
    return this.state.roles;
  }

  get metadata(): Metadata {
    return this.state.metadata;
  }

  get version(): number {
    return this.state.version;
  }

  get deletionRequestedAt(): Date | undefined {
    return this.state.deletionRequestedAt;
  }

  get sessionGeneration(): SessionGeneration {
    return this.state.sessionGeneration;
  }

  /** After a write, advances the in-memory version so the `ETag` matches storage. */
  syncVersion(outcome: WriteOutcome): void {
    this.state = Object.freeze({
      ...this.state,
      version: versionAfter(this.state.version, outcome)
    });
  }

  /**
   * Applies a role delta over the manageable (elevated) roles only (`add` /
   * `remove`): the base role `user` can never reach this method. Computes the
   * resulting set `current.remove(remove).add(add)`; when it equals the current
   * set the change is a no-op (roles and audit metadata untouched). Otherwise
   * sets the new roles and records `actor`/`at` as the audit update.
   */
  changeRoles(
    add: ManageableRole[],
    remove: ManageableRole[],
    actor: string,
    at: Date
  ): RoleChange {
    const currentRoles = this.state.roles;
    const nextRoles = currentRoles.remove(remove).add(add);

    // Base role is permanent: it is not a manageable role, so the delta can
    // never remove it and the result can never be empty. Guarded as an
    // unreachable safety net (never an HTTP path).
    if (!nextRoles.has(BASE_ROLE)) {
      throw new InvalidArgumentException(
        `<User> cannot drop the base role <${BASE_ROLE}>`
      );
    }

    if (nextRoles.equals(currentRoles)) {
      return { added: [], removed: [] };
    }

    this.state = Object.freeze({
      ...this.state,
      roles: nextRoles,
      metadata: Metadata.update(this.state.metadata, actor, at)
    });

    return {
      added: nextRoles.remove(currentRoles.toPrimitives()).toPrimitives(),
      removed: currentRoles.remove(nextRoles.toPrimitives()).toPrimitives()
    };
  }

  toPrimitives(): UserPrimitives {
    const { password, emailTokens, termsAcceptance, deletionRequestedAt } =
      this.state;
    const sessionGeneration = this.sessionGeneration.toPrimitives();

    return {
      id: this.id,
      email: this.email.value,
      username: this.username.value,
      ...(password !== undefined && { password: password.value }),
      emailValidated: this.emailValidated,
      authMethods: this.authMethods.map((method) => method.toPrimitives()),
      ...(emailTokens.length > 0 && {
        emailTokens: emailTokens.map((token) => token.toPrimitives())
      }),
      roles: this.roles.toPrimitives(),
      metadata: this.metadata.toPrimitives(),
      ...(termsAcceptance !== undefined && {
        termsAcceptance: termsAcceptance.toPrimitives()
      }),
      ...(deletionRequestedAt !== undefined && { deletionRequestedAt }),
      ...(sessionGeneration !== undefined && { sessionGeneration }),
      version: this.version
    };
  }

  findAuthMethod(
    provider: UserAuthMethodPrimitives['provider']
  ): UserAuthMethod | undefined {
    return this.authMethods.find((method) => method.provider === provider);
  }

  /** Stores `token`, replacing any token of the same purpose. */
  issueEmailToken(token: EmailToken, at: Date): void {
    this.commit(
      {
        emailTokens: [
          ...this.state.emailTokens.filter(
            (stored) => stored.purpose !== token.purpose
          ),
          token
        ]
      },
      at
    );
  }

  /**
   * Validates the email with an unexpired activation token, which is used up
   * in the same change. Any other case is the same uniform refusal.
   */
  activate(tokenHash: string, at: Date): void {
    const token = this.state.emailValidated
      ? undefined
      : this.state.emailTokens.find((stored) =>
          stored.matches('activation', tokenHash)
        );

    if (token === undefined || token.isExpiredAt(at)) {
      throw new InvalidEmailTokenException();
    }

    this.commit(
      {
        emailValidated: true,
        emailTokens: this.state.emailTokens.filter((stored) => stored !== token)
      },
      at
    );
  }

  /**
   * Replaces the local password, keeping when the local method was linked, and
   * closes every session but the one that asks. That one must still be open:
   * the exemption would open it again.
   */
  changePassword(
    hash: PasswordHash,
    session: SessionOfGeneration,
    at: Date
  ): void {
    if (!this.admitsSession(session)) throw new InvalidSessionException();

    if (this.state.password === undefined) {
      throw new DomainUnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
    }

    this.commit(
      {
        password: hash,
        authMethods: this.state.authMethods.map((method) =>
          method.isLocal() ? method.withPassword(hash) : method
        ),
        sessionGeneration: this.sessionGeneration.next(session.id)
      },
      at
    );
  }

  /**
   * True while the unexpired reset token was issued less than
   * `PASSWORD_RESET_THROTTLE_WINDOW_MS` ago. The issue time is derived from
   * `expiresAt`, so it assumes tokens live `PASSWORD_RESET_TOKEN_TTL_MS`.
   */
  hasRecentResetToken(at: Date): boolean {
    const token = this.state.emailTokens.find(
      (stored) => stored.purpose === 'passwordReset'
    );
    if (token === undefined || token.isExpiredAt(at)) {
      return false;
    }

    return (
      token.expiresAt.getTime() - at.getTime() >
      PASSWORD_RESET_TOKEN_TTL_MS - PASSWORD_RESET_THROTTLE_WINDOW_MS
    );
  }

  /**
   * Resets the password using an unexpired passwordReset token. Proves inbox
   * ownership: validates the email, adds or updates the local auth method,
   * purges any activation and reset tokens, preserves third-party providers and
   * closes every session.
   */
  resetPassword(tokenHash: string, newPassword: PasswordHash, at: Date): void {
    const token = this.state.emailTokens.find((stored) =>
      stored.matches('passwordReset', tokenHash)
    );

    if (token === undefined || token.isExpiredAt(at)) {
      throw new InvalidEmailTokenException();
    }

    this.commit(
      {
        password: newPassword,
        emailValidated: true,
        authMethods: User.normalizeAuthMethods({
          authMethods: [...this.state.authMethods],
          password: newPassword,
          linkedAt: at
        }),
        emailTokens: this.state.emailTokens.filter(
          (stored) =>
            stored.purpose !== 'passwordReset' &&
            stored.purpose !== 'activation'
        ),
        sessionGeneration: this.sessionGeneration.next()
      },
      at
    );
  }

  /**
   * Links a non-local provider. On an unvalidated account the provider proves
   * control of the email, so whatever password was set before (possibly by
   * someone else) is removed with every pending token.
   */
  linkProvider(method: UserAuthMethod, at: Date): ProviderLinkOutcome {
    if (method.isLocal()) {
      throw new InvalidArgumentException(
        '<User> only non-local providers can be linked'
      );
    }

    if (this.findAuthMethod(method.provider) !== undefined) {
      return 'alreadyLinked';
    }

    if (!this.state.emailValidated) {
      this.securePendingAccount(method, at);
      return 'securedPendingAccount';
    }

    this.commit({ authMethods: [...this.state.authMethods, method] }, at);
    return 'linkedToActiveAccount';
  }

  /** PENDING and without an unexpired activation token (none counts as expired). */
  isReplaceableAt(at: Date): boolean {
    return !this.state.emailValidated && !this.hasUnexpiredActivation(at);
  }

  /**
   * Records the owner's request to delete the account and closes every session.
   * Asking again keeps the first request time and changes nothing.
   */
  requestDeletion(at: Date): void {
    if (this.isPendingDeletion()) return;

    this.commit(
      {
        deletionRequestedAt: at,
        sessionGeneration: this.sessionGeneration.next()
      },
      at
    );
  }

  /**
   * Leaves the account without a password. A reset by email gives it a new one;
   * the other ways to sign in stay. Always closes every session, because one
   * opened with Google or GitHub needs no password.
   */
  cancelPassword(at: Date): void {
    if (this.state.password === undefined) {
      this.closeSessions(at);
      return;
    }

    const { password: _password, ...rest } = this.state;

    this.state = Object.freeze({
      ...rest,
      authMethods: rest.authMethods.filter((stored) => !stored.isLocal()),
      emailTokens: rest.emailTokens.filter(
        (token) => token.purpose !== 'passwordReset'
      ),
      sessionGeneration: rest.sessionGeneration.next(),
      metadata: Metadata.update(rest.metadata, rest.username.value, at)
    });
  }

  /** Closes every session, also the one that a password change exempted. */
  closeSessions(at: Date): void {
    this.commit({ sessionGeneration: this.sessionGeneration.next() }, at);
  }

  admitsSession(session: SessionOfGeneration): boolean {
    return !this.isPendingDeletion() && this.sessionGeneration.admits(session);
  }

  isPendingDeletion(): boolean {
    return this.state.deletionRequestedAt !== undefined;
  }

  /** Only an ACTIVE account not waiting to be erased can log in or refresh. */
  canStartSession(): boolean {
    return this.state.emailValidated && !this.isPendingDeletion();
  }

  private securePendingAccount(method: UserAuthMethod, at: Date): void {
    const { password: _password, ...rest } = this.state;

    this.state = Object.freeze({
      ...rest,
      emailValidated: true,
      authMethods: [
        ...rest.authMethods.filter((stored) => !stored.isLocal()),
        method
      ],
      emailTokens: [],
      metadata: Metadata.update(rest.metadata, rest.username.value, at)
    });
  }

  private hasUnexpiredActivation(at: Date): boolean {
    return this.state.emailTokens.some(
      (token) => token.purpose === 'activation' && !token.isExpiredAt(at)
    );
  }

  /** Applies one change with the account's own username as the actor. */
  private commit(changes: Partial<UserState>, at: Date): void {
    this.state = Object.freeze({
      ...this.state,
      ...changes,
      metadata: Metadata.update(
        this.state.metadata,
        this.state.username.value,
        at
      )
    });
  }

  private static ensureOneTokenPerPurpose(tokens: EmailToken[]): void {
    const purposes = new Set(tokens.map((token) => token.purpose));
    const hashes = new Set(tokens.map((token) => token.tokenHash));

    if (purposes.size !== tokens.length || hashes.size !== tokens.length) {
      throw new InvalidArgumentException(
        '<User> holds at most one email token per purpose'
      );
    }
  }

  private static normalizeAuthMethods({
    authMethods,
    password,
    linkedAt
  }: {
    authMethods?: UserAuthMethod[];
    password?: PasswordHash;
    linkedAt: Date;
  }): UserAuthMethod[] {
    const methods = authMethods ? [...authMethods] : [];

    if (password !== undefined) {
      const localMethodIndex = methods.findIndex((method) => method.isLocal());
      const localMethod = methods[localMethodIndex];

      // A stored local method keeps when it was linked.
      if (localMethod !== undefined) {
        methods[localMethodIndex] = localMethod.withPassword(password);
      } else {
        methods.push(UserAuthMethod.local(password, linkedAt));
      }
    }

    return methods;
  }
}
