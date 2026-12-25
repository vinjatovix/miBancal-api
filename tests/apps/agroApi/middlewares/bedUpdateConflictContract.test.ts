import path from 'node:path';
import express, { type Express } from 'express';
import httpStatus from 'http-status';
import { assertResponseMatchesOpenApi } from 'pure-openapi-assert';
import request from 'supertest';

import { errorHandler } from '../../../../src/apps/agroApi/middlewares/errorHandler.js';
import { DomainConflictException } from '../../../../src/Contexts/shared/domain/errors/index.js';
import type { AppLogger } from '../../../../src/Contexts/shared/plugins/index.js';
import { random } from '../../../Contexts/shared/fixtures/random.js';

class MockAppLogger implements AppLogger {
  debug = jest.fn();
  info = jest.fn();
  warn = jest.fn();
  error = jest.fn();
}

const BED_UPDATE_OPERATION = {
  path: '/api/v1/beds/{id}',
  method: 'PATCH'
} as const;

const openApiSpecPath = (): string =>
  path.resolve(process.cwd(), 'src/apps/agroApi/openapi/openapi.yaml');

const buildApp = (errorToThrow: () => Error): Express => {
  const app = express();
  app.use(express.json());
  app.patch('/api/v1/beds/:id', (_req, _res, next) => {
    next(errorToThrow());
  });
  app.use(errorHandler({ logger: new MockAppLogger() }));

  return app;
};

const conflictCauses: ReadonlyArray<{
  cause: string;
  errors: Record<string, string>;
}> = [
  {
    cause: 'an active crop falling outside the bed',
    errors: {
      conflictType: 'bounds',
      cropId: random.uuid(),
      coordinates: '(90, 50)',
      bedBounds: '60x100'
    }
  },
  {
    cause: 'an overlap with another placed bed',
    errors: { conflictType: 'bedOverlap', bedId: random.uuid() }
  },
  {
    cause: 'the bed changed concurrently',
    errors: { conflictType: 'concurrentModification', bedId: random.uuid() }
  },
  {
    cause: 'the location changed concurrently',
    errors: {
      conflictType: 'concurrentModification',
      locationId: random.uuid()
    }
  },
  {
    cause: 'a destination of another owner',
    errors: { conflictType: 'differentOwner' }
  }
];

const refuseUpdate = async (
  errors: Record<string, string>
): Promise<request.Response> => {
  const app = buildApp(
    () => new DomainConflictException('Bed update refused', errors)
  );

  return request(app)
    .patch(`/api/v1/beds/${random.uuid()}`)
    .send({ width: 60 });
};

const assertMatchesBedUpdateContract = async (
  response: request.Response
): Promise<void> =>
  assertResponseMatchesOpenApi({
    specPath: openApiSpecPath(),
    ...BED_UPDATE_OPERATION,
    status: response.status,
    body: response.body,
    headers: { 'content-type': String(response.headers['content-type']) }
  });

describe('Bed update conflict response OpenAPI contract', () => {
  it.each(conflictCauses)(
    'matches the contract when the update is refused for $cause',
    async ({ errors }) => {
      const response = await refuseUpdate(errors);

      expect(response.status).toBe(httpStatus.CONFLICT);
      expect(response.body).toMatchObject({ errors });
      await assertMatchesBedUpdateContract(response);
    }
  );

  it('does not accept a conflict type outside the declared causes', async () => {
    const response = await refuseUpdate({
      conflictType: 'duplicateName',
      bedId: random.uuid()
    });

    await expect(assertMatchesBedUpdateContract(response)).rejects.toThrow(
      /conflictType/
    );
  });
});
