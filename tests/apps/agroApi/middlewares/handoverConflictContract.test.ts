import path from 'node:path';
import express, { type Express } from 'express';
import httpStatus from 'http-status';
import { assertResponseMatchesOpenApi } from 'pure-openapi-assert';
import request from 'supertest';

import { errorHandler } from '../../../../src/apps/agroApi/middlewares/errorHandler.js';
import { DomainConflictException } from '../../../../src/Contexts/shared/domain/errors/index.js';
import { random } from '../../../Contexts/shared/fixtures/random.js';

type Conflict = { cause: string; errors?: Record<string, string> };

const CROPS_OPERATION = '/api/v1/plant-instances/handover';
const BED_OPERATION = '/api/v1/beds/{id}/handover';

const concurrentBedChange: Conflict = {
  cause: 'a bed that changed concurrently',
  errors: { conflictType: 'concurrentModification', bedId: random.uuid() }
};

const giversOwnPlace: Conflict = {
  cause: 'a destination of the giver',
  errors: { conflictType: 'sameOwner' }
};

const appRefusingWith = ({ errors }: Conflict): Express => {
  const app = express();
  app.use((_req, _res, next) => {
    next(new DomainConflictException('Handover refused', errors));
  });
  app.use(
    errorHandler({
      logger: {
        debug: jest.fn(),
        info: jest.fn(),
        warn: jest.fn(),
        error: jest.fn()
      }
    })
  );

  return app;
};

const refuse = async (
  operation: string,
  conflict: Conflict
): Promise<request.Response> =>
  request(appRefusingWith(conflict)).post(
    operation.replace('{id}', random.uuid())
  );

const assertMatchesContract = async (
  operation: string,
  response: request.Response
): Promise<void> =>
  assertResponseMatchesOpenApi({
    specPath: path.resolve(
      process.cwd(),
      'src/apps/agroApi/openapi/openapi.yaml'
    ),
    path: operation,
    method: 'POST',
    status: response.status,
    body: response.body,
    headers: { 'content-type': String(response.headers['content-type']) }
  });

describe('Handover conflict response OpenAPI contract', () => {
  it.each<Conflict>([
    giversOwnPlace,
    {
      cause: 'beds of two people',
      errors: { conflictType: 'differentOwner' }
    },
    { cause: 'a harvested or dead crop' },
    {
      cause: 'a crop outside the bed',
      errors: {
        conflictType: 'bounds',
        itemIndex: '0',
        cropId: random.uuid(),
        coordinates: '(500, 50)',
        bedBounds: '100x100'
      }
    },
    {
      cause: 'two crops of the request in the same place',
      errors: {
        conflictType: 'internal',
        itemIndex: '0',
        collidingWithIndex: '1',
        distance: '7.50cm',
        minRequired: '15.00cm'
      }
    },
    {
      cause: 'a crop already in the bed',
      errors: {
        conflictType: 'existing',
        itemIndex: '0',
        collidingWithCropId: random.uuid(),
        rule: 'onePerPosition'
      }
    },
    concurrentBedChange
  ])('matches the contract of loose crops for $cause', async (conflict) => {
    const response = await refuse(CROPS_OPERATION, conflict);

    expect(response.status).toBe(httpStatus.CONFLICT);
    await assertMatchesContract(CROPS_OPERATION, response);
  });

  it('does not accept a cause that loose crops never have', async () => {
    const response = await refuse(CROPS_OPERATION, {
      cause: 'a fixed bed',
      errors: { conflictType: 'immovableBedType', bedId: random.uuid() }
    });

    await expect(
      assertMatchesContract(CROPS_OPERATION, response)
    ).rejects.toThrow(/conflictType/);
  });

  it.each<Conflict>([
    giversOwnPlace,
    {
      cause: 'a fixed bed',
      errors: {
        conflictType: 'immovableBedType',
        bedId: random.uuid(),
        bedType: 'in_ground'
      }
    },
    {
      cause: 'a bed without a type',
      errors: { conflictType: 'immovableBedType', bedId: random.uuid() }
    },
    concurrentBedChange,
    {
      cause: 'a garden that changed concurrently',
      errors: {
        conflictType: 'concurrentModification',
        locationId: random.uuid()
      }
    }
  ])('matches the contract of a bed for $cause', async (conflict) => {
    const response = await refuse(BED_OPERATION, conflict);

    expect(response.status).toBe(httpStatus.CONFLICT);
    await assertMatchesContract(BED_OPERATION, response);
  });

  it('does not accept a cause that a bed never has', async () => {
    const response = await refuse(BED_OPERATION, {
      cause: 'an overlap',
      errors: { conflictType: 'bedOverlap', bedId: random.uuid() }
    });

    await expect(
      assertMatchesContract(BED_OPERATION, response)
    ).rejects.toThrow(/conflictType/);
  });
});
