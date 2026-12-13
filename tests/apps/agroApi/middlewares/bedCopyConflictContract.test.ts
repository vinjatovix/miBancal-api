import path from 'node:path';
import express, { type Express } from 'express';
import httpStatus from 'http-status';
import { assertResponseMatchesOpenApi } from 'pure-openapi-assert';
import request from 'supertest';

import { errorHandler } from '../../../../src/apps/agroApi/middlewares/errorHandler.js';
import {
  DomainConcurrentModificationException,
  DomainConflictException
} from '../../../../src/Contexts/shared/domain/errors/index.js';
import type { AppLogger } from '../../../../src/Contexts/shared/plugins/index.js';
import { random } from '../../../Contexts/shared/fixtures/random.js';

class MockAppLogger implements AppLogger {
  debug = jest.fn();
  info = jest.fn();
  warn = jest.fn();
  error = jest.fn();
}

const BED_COPY_OPERATION = {
  path: '/api/v1/beds/{id}/copies',
  method: 'POST'
} as const;

const openApiSpecPath = (): string =>
  path.resolve(process.cwd(), 'src/apps/agroApi/openapi/openapi.yaml');

const buildApp = (errorToThrow: () => Error): Express => {
  const app = express();
  app.use(express.json());
  app.post('/api/v1/beds/:id/copies', (_req, _res, next) => {
    next(errorToThrow());
  });
  app.use(errorHandler({ logger: new MockAppLogger() }));

  return app;
};

const assertMatchesBedCopyContract = async (
  response: request.Response
): Promise<void> =>
  assertResponseMatchesOpenApi({
    specPath: openApiSpecPath(),
    ...BED_COPY_OPERATION,
    status: response.status,
    body: response.body,
    headers: { 'content-type': String(response.headers['content-type']) }
  });

const conflictCauses: ReadonlyArray<{
  cause: string;
  errorFactory: () => Error;
}> = [
  {
    cause: 'concurrentModification with bedId',
    errorFactory: () =>
      new DomainConflictException('Bed was modified concurrently', {
        conflictType: 'concurrentModification',
        bedId: random.uuid()
      })
  },
  {
    cause: 'concurrentModification with locationId',
    errorFactory: () =>
      new DomainConflictException('Location was modified concurrently', {
        conflictType: 'concurrentModification',
        locationId: random.uuid()
      })
  },
  {
    cause: 'concurrentModification without ids (transaction retry exhaustion)',
    errorFactory: () => new DomainConcurrentModificationException()
  },
  {
    cause: 'bedOverlap with copyIndex as string',
    errorFactory: () =>
      new DomainConflictException('Bed placement collides', {
        conflictType: 'bedOverlap',
        bedId: random.uuid(),
        copyIndex: '2'
      })
  },
  {
    cause: 'duplicate copy id in use without conflictType',
    errorFactory: () =>
      new DomainConflictException('Duplicate document with id', {
        bedId: random.uuid()
      })
  }
];

describe('Bed copy conflict response OpenAPI contract', () => {
  it.each(conflictCauses)(
    'matches the contract when copy is refused for $cause',
    async ({ errorFactory }) => {
      const app = buildApp(errorFactory);

      const response = await request(app)
        .post(`/api/v1/beds/${random.uuid()}/copies`)
        .send({
          includeCrops: false,
          copies: [{ id: random.uuid(), position: { x: 100, y: 100 } }]
        });

      expect(response.status).toBe(httpStatus.CONFLICT);
      await assertMatchesBedCopyContract(response);
    }
  );
});
