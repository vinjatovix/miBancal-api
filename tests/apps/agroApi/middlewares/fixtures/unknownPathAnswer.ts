import httpStatus from 'http-status';
import type { Response } from 'supertest';

import { UNKNOWN_PATH_MESSAGE } from '../../../../../src/apps/agroApi/middlewares/index.js';

export const expectUnknownPathAnswer = (response: Response): void => {
  expect(response.status).toBe(httpStatus.NOT_FOUND);
  expect(response.headers['content-type']).toMatch(/^application\/json/);
  expect(response.body).toStrictEqual({ message: UNKNOWN_PATH_MESSAGE });
};
