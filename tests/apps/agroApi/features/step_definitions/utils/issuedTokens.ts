import { assert } from 'chai';

import { currentResponse } from './requests.js';
import type { AgroWorld } from './world.js';

export type TokenClaims = Record<string, unknown> & {
  iat: number;
  exp: number;
};

/** Claims of a session token, read without checking its signature. */
export const decodeClaims = (token: string): TokenClaims => {
  const [, payload] = token.split('.');
  assert.exists(payload, 'The auth token is not a JWT');

  return JSON.parse(
    Buffer.from(payload, 'base64url').toString('utf-8')
  ) as TokenClaims;
};

export const tokenInResponse = async (world: AgroWorld): Promise<string> => {
  const { token } = (await currentResponse(world)).body as { token?: unknown };
  if (typeof token !== 'string') {
    assert.fail('No auth token in the response');
  }

  return token;
};
