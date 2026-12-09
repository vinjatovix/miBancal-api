import { DomainUnauthorizedException } from '../../../shared/domain/errors/index.js';
import type { GithubIdentityProviderTool } from '../../../shared/plugins/index.js';
import type { AuthenticateWithGithubRequest } from '../interfaces/index.js';
import type { ProviderUserResolver } from '../services/ProviderUserResolver.js';
import type { SessionTokenIssuer } from '../services/SessionTokenIssuer.js';
import type { TermsOfUse } from '../services/TermsOfUse.js';

const INVALID_GITHUB_AUTHORIZATION_MESSAGE = 'Invalid GitHub authorization';

export type AuthenticateWithGithubDependencies = {
  githubIdentityProvider: GithubIdentityProviderTool;
  providerUserResolver: ProviderUserResolver;
  sessionTokenIssuer: SessionTokenIssuer;
  termsOfUse: TermsOfUse;
};

export class AuthenticateWithGithub {
  private readonly githubIdentityProvider: GithubIdentityProviderTool;
  private readonly providerUserResolver: ProviderUserResolver;
  private readonly sessionTokenIssuer: SessionTokenIssuer;
  private readonly termsOfUse: TermsOfUse;

  constructor({
    githubIdentityProvider,
    providerUserResolver,
    sessionTokenIssuer,
    termsOfUse
  }: AuthenticateWithGithubDependencies) {
    this.githubIdentityProvider = githubIdentityProvider;
    this.providerUserResolver = providerUserResolver;
    this.sessionTokenIssuer = sessionTokenIssuer;
    this.termsOfUse = termsOfUse;
  }

  async run({
    code,
    codeVerifier,
    acceptedTermsVersion
  }: AuthenticateWithGithubRequest): Promise<string> {
    this.termsOfUse.ensureCurrent(acceptedTermsVersion);

    const identity = await this.githubIdentityProvider.fetchIdentity(
      code,
      codeVerifier
    );

    if (!identity) {
      throw new DomainUnauthorizedException(
        INVALID_GITHUB_AUTHORIZATION_MESSAGE
      );
    }

    const user = await this.providerUserResolver.resolve({
      provider: 'github',
      providerUserId: identity.userId,
      email: identity.email,
      invalidAuthorizationMessage: INVALID_GITHUB_AUTHORIZATION_MESSAGE,
      termsVersion: acceptedTermsVersion
    });

    return this.sessionTokenIssuer.issue(user);
  }
}
