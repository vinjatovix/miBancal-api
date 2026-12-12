import type { TokenPayload } from 'google-auth-library';

const GITHUB_ACCESS_TOKEN = 'access_token';
const GOOGLE_EMAIL_VERIFIED = 'email_verified';

type GoogleIdTokenClaims = Omit<Partial<TokenPayload>, 'email_verified'> & {
  emailVerified?: boolean;
};

export function githubTokenResponse(
  accessToken: string
): Record<string, string> {
  return { [GITHUB_ACCESS_TOKEN]: accessToken };
}

export function googleIdTokenPayload({
  emailVerified,
  ...claims
}: GoogleIdTokenClaims): Partial<TokenPayload> {
  return emailVerified === undefined
    ? claims
    : { ...claims, [GOOGLE_EMAIL_VERIFIED]: emailVerified };
}
