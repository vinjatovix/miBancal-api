import httpStatus from 'http-status';
import { z } from 'zod';

import {
  activateRequest,
  githubAuthRequest,
  googleAuthRequest,
  loginRequest,
  registerRequest,
  signOutRequest,
  updatePasswordRequest,
  withMatchingPasswords
} from '../../../../../src/apps/agroApi/controllers/Auth/requestSchemas.js';
import type { RequestSchemas } from '../../../../../src/apps/agroApi/middlewares/validateRequest.js';
import { PASSWORDS_DO_NOT_MATCH_MESSAGE } from '../../../../../src/Contexts/Auth/application/index.js';
import { HttpError } from '../../../../../src/shared/errors/index.js';
import { CURRENT_TERMS_VERSION } from '../../../../Contexts/Auth/domain/mothers/index.js';
import { UNKNOWN_FIELD_MESSAGE } from '../../middlewares/fixtures/validationErrorContract.js';

import {
  buildRequest,
  buildResponse,
  runWithValidation
} from '../../shared/fixtures/httpFakes.js';
import {
  buildGithubAuthBody,
  buildGoogleAuthBody,
  buildLoginBody,
  buildRegisterBody,
  buildUpdatePasswordBody,
  STRONG_PASSWORD as STRONG
} from './fixtures/authBodies.js';

type RequestParts = Parameters<typeof buildRequest>[0];

const validate = (
  schemas: RequestSchemas,
  parts: RequestParts
): Promise<unknown> =>
  runWithValidation(schemas, buildRequest(parts), buildResponse().res);

const errorsOf = async (
  schemas: RequestSchemas,
  parts: RequestParts
): Promise<Record<string, string>> => {
  const error = await validate(schemas, parts);

  expect(error).toBeInstanceOf(HttpError);
  expect((error as HttpError).statusCode).toBe(httpStatus.BAD_REQUEST);

  return (error as HttpError).errors ?? {};
};

const withoutTermsVersion = (body: Record<string, unknown>) => {
  const { acceptedTermsVersion: _acceptedTermsVersion, ...rest } = body;
  return rest;
};

const INVALID_TERMS_VERSIONS: Array<[string, unknown]> = [
  ['an empty', ''],
  ['a numeric', 123]
];

const issuesOf = (result: z.ZodSafeParseResult<unknown>): z.core.$ZodIssue[] =>
  result.success ? [] : result.error.issues;

const messagesAt = (
  result: z.ZodSafeParseResult<unknown>,
  key: string
): string[] =>
  issuesOf(result)
    .filter((issue) => issue.path.join('.') === key)
    .map((issue) => issue.message);

describe('password rules', () => {
  describe('withMatchingPasswords', () => {
    const schema = withMatchingPasswords(
      z.object({
        username: z.string(),
        password: z.string(),
        repeatPassword: z.string()
      })
    );

    it('reports the mismatch under repeatPassword with other failing fields', () => {
      const result = schema.safeParse({
        password: STRONG,
        repeatPassword: `${STRONG}x`
      });

      expect(messagesAt(result, 'repeatPassword')).toEqual([
        PASSWORDS_DO_NOT_MATCH_MESSAGE
      ]);
      expect(messagesAt(result, 'username')).toHaveLength(1);
    });

    it('does not run when a password is not a string', () => {
      const result = schema.safeParse({
        username: 'user',
        password: STRONG,
        repeatPassword: 1
      });

      expect(messagesAt(result, 'repeatPassword')).not.toContain(
        PASSWORDS_DO_NOT_MATCH_MESSAGE
      );
    });

    it('accepts matching passwords', () => {
      const result = schema.safeParse({
        username: 'user',
        password: STRONG,
        repeatPassword: STRONG
      });

      expect(result.success).toBe(true);
    });
  });
});

describe('Auth request schemas', () => {
  describe('registerRequest', () => {
    it('accepts a valid body', async () => {
      await expect(
        validate(registerRequest, { body: buildRegisterBody() })
      ).resolves.toBeUndefined();
    });

    it('reports every invalid field without echoing values', async () => {
      const errors = await errorsOf(registerRequest, {
        body: { email: 'aaJaa', password: 1234, repeatPassword: 1234 }
      });

      expect(Object.keys(errors)).toEqual([
        'id',
        'email',
        'username',
        'password',
        'repeatPassword',
        'acceptedTermsVersion'
      ]);
      Object.values(errors).forEach((message) => {
        expect(message).not.toContain('aaJaa');
        expect(message).not.toContain('1234');
      });
    });

    it('rejects an email outside the strict format', async () => {
      const errors = await errorsOf(registerRequest, {
        body: buildRegisterBody({ email: 'a!b@example.com' })
      });

      expect(Object.keys(errors)).toEqual(['email']);
    });

    it('rejects an id that is not an RFC UUID', async () => {
      const errors = await errorsOf(registerRequest, {
        body: buildRegisterBody({ id: '12345678-1234-1234-1234-123456789012' })
      });

      expect(Object.keys(errors)).toEqual(['id']);
    });

    it('leaves password strength to the domain', async () => {
      await expect(
        validate(registerRequest, {
          body: buildRegisterBody({ password: 'weak', repeatPassword: 'weak' })
        })
      ).resolves.toBeUndefined();
    });

    it('reports a mismatch under repeatPassword', async () => {
      const errors = await errorsOf(registerRequest, {
        body: buildRegisterBody({ repeatPassword: `${STRONG}x` })
      });

      expect(errors).toEqual({
        repeatPassword: PASSWORDS_DO_NOT_MATCH_MESSAGE
      });
    });

    it('requires the accepted terms version', async () => {
      const errors = await errorsOf(registerRequest, {
        body: withoutTermsVersion(buildRegisterBody())
      });

      expect(Object.keys(errors)).toEqual(['acceptedTermsVersion']);
    });

    it.each(INVALID_TERMS_VERSIONS)(
      'rejects %s accepted terms version',
      async (_case, acceptedTermsVersion) => {
        const errors = await errorsOf(registerRequest, {
          body: buildRegisterBody({ acceptedTermsVersion })
        });

        expect(Object.keys(errors)).toEqual(['acceptedTermsVersion']);
      }
    );

    it('leaves the comparison with the current terms version to the application', async () => {
      await expect(
        validate(registerRequest, {
          body: buildRegisterBody({ acceptedTermsVersion: '2026-06-01' })
        })
      ).resolves.toBeUndefined();
    });
  });

  describe('loginRequest', () => {
    it('accepts a valid body', async () => {
      await expect(
        validate(loginRequest, { body: buildLoginBody() })
      ).resolves.toBeUndefined();
    });

    it('rejects an email outside the strict format', async () => {
      const errors = await errorsOf(loginRequest, {
        body: buildLoginBody({ email: 'a!b@example.com' })
      });

      expect(Object.keys(errors)).toEqual(['email']);
    });

    it('reports unknown body and query fields under their own key', async () => {
      const errors = await errorsOf(loginRequest, {
        query: { foo: '1' },
        body: buildLoginBody({ bar: 1 })
      });

      expect(errors).toEqual({
        foo: UNKNOWN_FIELD_MESSAGE,
        bar: UNKNOWN_FIELD_MESSAGE
      });
    });
  });

  describe('googleAuthRequest', () => {
    it('accepts a valid body', async () => {
      await expect(
        validate(googleAuthRequest, { body: buildGoogleAuthBody() })
      ).resolves.toBeUndefined();
    });

    it('rejects a missing idToken', async () => {
      const errors = await errorsOf(googleAuthRequest, {
        body: { acceptedTermsVersion: CURRENT_TERMS_VERSION }
      });

      expect(Object.keys(errors)).toEqual(['idToken']);
    });

    it('requires the accepted terms version', async () => {
      const errors = await errorsOf(googleAuthRequest, {
        body: withoutTermsVersion(buildGoogleAuthBody())
      });

      expect(Object.keys(errors)).toEqual(['acceptedTermsVersion']);
    });

    it.each(INVALID_TERMS_VERSIONS)(
      'rejects %s accepted terms version',
      async (_case, acceptedTermsVersion) => {
        const errors = await errorsOf(googleAuthRequest, {
          body: buildGoogleAuthBody({ acceptedTermsVersion })
        });

        expect(Object.keys(errors)).toEqual(['acceptedTermsVersion']);
      }
    );
  });

  describe('githubAuthRequest', () => {
    it('accepts a valid body', async () => {
      await expect(
        validate(githubAuthRequest, { body: buildGithubAuthBody() })
      ).resolves.toBeUndefined();
    });

    it('requires the accepted terms version', async () => {
      const errors = await errorsOf(githubAuthRequest, {
        body: withoutTermsVersion(buildGithubAuthBody())
      });

      expect(Object.keys(errors)).toEqual(['acceptedTermsVersion']);
    });

    it.each(INVALID_TERMS_VERSIONS)(
      'rejects %s accepted terms version',
      async (_case, acceptedTermsVersion) => {
        const errors = await errorsOf(githubAuthRequest, {
          body: buildGithubAuthBody({ acceptedTermsVersion })
        });

        expect(Object.keys(errors)).toEqual(['acceptedTermsVersion']);
      }
    );

    it('still rejects an unknown field sent next to the terms version', async () => {
      const errors = await errorsOf(githubAuthRequest, {
        body: buildGithubAuthBody({ extra: 'x' })
      });

      expect(errors).toEqual({ extra: UNKNOWN_FIELD_MESSAGE });
    });
  });

  describe('activateRequest', () => {
    it('accepts a token', async () => {
      await expect(
        validate(activateRequest, { body: { token: 'token' } })
      ).resolves.toBeUndefined();
    });

    it.each([
      ['an empty token', ''],
      ['a token longer than 512 characters', 'a'.repeat(513)],
      ['a token that is not a string', 123]
    ])('rejects %s', async (_case, token) => {
      const errors = await errorsOf(activateRequest, { body: { token } });

      expect(Object.keys(errors)).toEqual(['token']);
    });

    it('rejects any other body field', async () => {
      const errors = await errorsOf(activateRequest, {
        body: { token: 'token', a: 1 }
      });

      expect(errors).toEqual({ a: UNKNOWN_FIELD_MESSAGE });
    });
  });

  describe('updatePasswordRequest', () => {
    it('accepts a valid body', async () => {
      await expect(
        validate(updatePasswordRequest, { body: buildUpdatePasswordBody() })
      ).resolves.toBeUndefined();
    });

    it('reports a mismatch together with an unknown field', async () => {
      const errors = await errorsOf(updatePasswordRequest, {
        body: buildUpdatePasswordBody({
          repeatPassword: `${STRONG}x`,
          extra: true
        })
      });

      expect(errors).toEqual({
        repeatPassword: PASSWORDS_DO_NOT_MATCH_MESSAGE,
        extra: UNKNOWN_FIELD_MESSAGE
      });
    });
  });
});

describe('signOutRequest', () => {
  it.each([
    ['no body', {}],
    ['an empty body', { body: {} }]
  ])('accepts %s', async (_case, parts) => {
    expect(await validate(signOutRequest, parts)).toBeUndefined();
  });

  it.each([
    ['field', { body: { sessionId: 'one' } }],
    ['query parameter', { query: { sessionId: 'one' } }]
  ])('refuses an unknown %s', async (_case, parts) => {
    expect(await errorsOf(signOutRequest, parts)).toEqual(
      expect.objectContaining({ sessionId: UNKNOWN_FIELD_MESSAGE })
    );
  });
});
