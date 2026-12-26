import type { Response } from 'express';

import { auth } from '../../../../src/apps/agroApi/middlewares/auth.js';
import {
  ADMITTED,
  buildAuthentication,
  containerOf
} from './fixtures/authentication.js';
import { buildFakeRequest } from './fixtures/requestLoggerFakes.js';

describe('auth middleware', () => {
  it('authenticates with the components of the container', async () => {
    const req = Object.assign(
      buildFakeRequest({ headers: { authorization: 'Bearer the-token' } }),
      { container: containerOf(buildAuthentication()) }
    );
    const res = { locals: {} } as Response;
    const next = jest.fn();

    await auth(req, res, next);

    expect(res.locals).toEqual(ADMITTED);
    expect(next).toHaveBeenCalledWith();
  });
});
