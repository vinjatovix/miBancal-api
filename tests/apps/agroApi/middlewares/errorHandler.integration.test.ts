import express, { type Express } from 'express';
import httpStatus from 'http-status';
import request from 'supertest';

import { errorHandler } from '../../../../src/apps/agroApi/middlewares/errorHandler.js';
import type { AppLogger } from '../../../../src/Contexts/shared/plugins/index.js';

class MockAppLogger implements AppLogger {
  debug = jest.fn();
  info = jest.fn();
  warn = jest.fn();
  error = jest.fn();
}

const BODY_LIMIT_BYTES = 1024;

const buildApp = (logger: AppLogger): Express => {
  const app = express();
  app.use(express.json({ limit: BODY_LIMIT_BYTES }));
  app.post('/echo', (req, res) => {
    res.status(httpStatus.OK).json(req.body);
  });
  app.use(errorHandler({ logger }));
  return app;
};

describe('errorHandler with the JSON body parser', () => {
  it('answers 413 without logging an unexpected error when the body exceeds the limit', async () => {
    const logger = new MockAppLogger();
    const oversizedBody = { notes: 'x'.repeat(BODY_LIMIT_BYTES * 2) };

    const response = await request(buildApp(logger))
      .post('/echo')
      .send(oversizedBody);

    expect(response.status).toBe(httpStatus.REQUEST_ENTITY_TOO_LARGE);
    expect(response.body).toHaveProperty('errors.body');
    expect(logger.error).not.toHaveBeenCalled();
  });
});
