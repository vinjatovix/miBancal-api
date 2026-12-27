import { DomainUnauthorizedException } from '../../../shared/domain/errors/index.js';
import type { GoogleIdTokenVerifierTool } from '../../../shared/plugins/index.js';
import type { AuthenticateWithGoogleRequest } from '../interfaces/index.js';
import type { ProviderUserResolver } from '../services/ProviderUserResolver.js';
import type { SessionOpener } from '../services/SessionOpener.js';
import type { TermsOfUse } from '../services/TermsOfUse.js';

const INVALID_GOOGLE_TOKEN_MESSAGE = 'Invalid Google token';

export type AuthenticateWithGoogleDependencies = {
  googleIdTokenVerifier: GoogleIdTokenVerifierTool;
  providerUserResolver: ProviderUserResolver;
  sessionOpener: SessionOpener;
  termsOfUse: TermsOfUse;
};

export class AuthenticateWithGoogle {
  private readonly googleIdTokenVerifier: GoogleIdTokenVerifierTool;
  private readonly providerUserResolver: ProviderUserResolver;
  private readonly sessionOpener: SessionOpener;
  private readonly termsOfUse: TermsOfUse;

  constructor({
    googleIdTokenVerifier,
    providerUserResolver,
    sessionOpener,
    termsOfUse
  }: AuthenticateWithGoogleDependencies) {
    this.googleIdTokenVerifier = googleIdTokenVerifier;
    this.providerUserResolver = providerUserResolver;
    this.sessionOpener = sessionOpener;
    this.termsOfUse = termsOfUse;
  }

  async run({
    idToken,
    acceptedTermsVersion
  }: AuthenticateWithGoogleRequest): Promise<string> {
    this.termsOfUse.ensureCurrent(acceptedTermsVersion);

    const tokenPayload =
      await this.googleIdTokenVerifier.verifyIdToken(idToken);

    if (!tokenPayload?.email || !tokenPayload?.sub) {
      throw new DomainUnauthorizedException(INVALID_GOOGLE_TOKEN_MESSAGE);
    }

    if (!tokenPayload.emailVerified) {
      throw new DomainUnauthorizedException(INVALID_GOOGLE_TOKEN_MESSAGE);
    }

    const user = await this.providerUserResolver.resolve({
      provider: 'google',
      providerUserId: tokenPayload.sub,
      email: tokenPayload.email,
      invalidAuthorizationMessage: INVALID_GOOGLE_TOKEN_MESSAGE,
      termsVersion: acceptedTermsVersion
    });

    return this.sessionOpener.open(user);
  }
}
