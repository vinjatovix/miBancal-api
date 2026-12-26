export interface LoginUserRequest {
  email: string;
  password: string;
}

export interface AuthenticateWithGoogleRequest {
  idToken: string;
  acceptedTermsVersion: string;
}

export interface AuthenticateWithGithubRequest {
  code: string;
  codeVerifier: string;
  acceptedTermsVersion: string;
}

export interface RegisterUserRequest extends LoginUserRequest {
  id: string;
  username: string;
  repeatPassword?: string;
  acceptedTermsVersion: string;
}

export interface UpdatePasswordRequest {
  password: string;
  repeatPassword: string;
  oldPassword: string;
}

export interface CurrentSession {
  userId: string;
  sessionId: string;
}

export interface UserSessionInfo {
  username: string;
  id: string;
  email: string;
  roles: string[];
}
