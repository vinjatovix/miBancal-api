import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { NextFunction } from 'express';
import httpStatus from 'http-status';

import { CopyBedController } from '../../../../../src/apps/agroApi/controllers/Beds/CopyBedController.js';
import { copyBedRequest } from '../../../../../src/apps/agroApi/controllers/Beds/requestSchemas.js';
import type { CopyBed } from '../../../../../src/Contexts/Agro/Beds/application/useCases/CopyBed.js';
import { createBedId } from '../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import type { UserSessionInfo } from '../../../../../src/Contexts/Auth/application/index.js';
import { createUserId } from '../../../../../src/Contexts/Auth/domain/UserId.js';
import { BedFactory } from '../../../../Contexts/Agro/Beds/domain/mothers/BedFactory.js';
import { random } from '../../../../Contexts/shared/fixtures/random.js';
import {
  buildNext,
  buildRequest,
  buildResponse,
  runWithValidation
} from '../../shared/fixtures/httpFakes.js';

describe('CopyBedController', () => {
  const sessionUser: UserSessionInfo = {
    id: random.uuid(),
    username: 'gardener',
    email: 'gardener@example.com',
    roles: ['user']
  };

  let copyBedMock: jest.Mocked<Pick<CopyBed, 'execute'>>;
  let controller: CopyBedController;

  beforeEach(() => {
    copyBedMock = {
      execute: jest.fn()
    };
    controller = new CopyBedController({
      copyBed: copyBedMock as unknown as CopyBed
    });
  });

  it('responds 201 with array of bed responses in order and sets layout ETag header', async () => {
    const originalId = random.uuid();
    const copy1 = BedFactory.create({
      id: createBedId(random.uuid()),
      userId: createUserId(sessionUser.id),
      version: 0
    });
    const copy2 = BedFactory.create({
      id: createBedId(random.uuid()),
      userId: createUserId(sessionUser.id),
      version: 0
    });

    copyBedMock.execute.mockResolvedValue({
      copies: [
        { bed: copy1, cropIds: [] },
        { bed: copy2, cropIds: [] }
      ],
      layoutTag: {
        version: 3,
        digest: 123456
      }
    });

    const req = buildRequest({
      params: { id: originalId },
      body: {
        includeCrops: false,
        copies: [
          { id: copy1.id, position: { x: 100, y: 0 } },
          { id: copy2.id, position: { x: 200, y: 0 } }
        ]
      }
    });
    const { res, status, json, set } = buildResponse({ user: sessionUser });
    const next = buildNext();

    await runWithValidation(copyBedRequest, req, res);
    await controller.run(req, res, next as NextFunction);

    expect(status).toHaveBeenCalledWith(httpStatus.CREATED);
    expect(set).toHaveBeenCalledWith('ETag', '"3-123456"');
    expect(copyBedMock.execute).toHaveBeenCalledWith(
      {
        bedId: originalId,
        includeCrops: false,
        copies: [
          { id: copy1.id, position: { x: 100, y: 0 } },
          { id: copy2.id, position: { x: 200, y: 0 } }
        ]
      },
      sessionUser
    );
    expect(json).toHaveBeenCalledWith([
      expect.objectContaining({ id: copy1.id, plantInstances: [] }),
      expect.objectContaining({ id: copy2.id, plantInstances: [] })
    ]);
  });

  it('passes unexpected errors to next middleware', async () => {
    const originalId = random.uuid();
    const failure = new Error('boom');
    copyBedMock.execute.mockRejectedValue(failure);

    const req = buildRequest({
      params: { id: originalId },
      body: {
        includeCrops: false,
        copies: [{ id: random.uuid(), position: { x: 100, y: 0 } }]
      }
    });
    const { res } = buildResponse({ user: sessionUser });
    const next = buildNext();

    await runWithValidation(copyBedRequest, req, res);
    await controller.run(req, res, next as NextFunction);

    expect(next).toHaveBeenCalledWith(failure);
  });
});
