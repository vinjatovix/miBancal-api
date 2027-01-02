import type { NextFunction } from 'express';
import httpStatus from 'http-status';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { LocationLayoutGetController } from '../../../../../src/apps/agroApi/controllers/Locations/LocationLayoutGetController.js';
import { getLocationLayoutRequest } from '../../../../../src/apps/agroApi/controllers/Locations/requestSchemas.js';
import { GetLocationLayout } from '../../../../../src/Contexts/Agro/Locations/application/useCases/GetLocationLayout.js';
import type { UserSessionInfo } from '../../../../../src/Contexts/Auth/application/index.js';
import { createUserId } from '../../../../../src/Contexts/Auth/domain/UserId.js';
import { DomainNotFoundException } from '../../../../../src/Contexts/shared/domain/errors/index.js';
import { BedRepositoryMock } from '../../../../Contexts/Agro/Beds/__mocks__/BedRepositoryMock.js';
import { GreenhouseRepositoryMock } from '../../../../Contexts/Agro/Greenhouses/__mocks__/GreenhouseRepositoryMock.js';
import { LocationRepositoryMock } from '../../../../Contexts/Agro/Locations/__mocks__/LocationRepositoryMock.js';
import { LocationFactory } from '../../../../Contexts/Agro/Locations/domain/mothers/LocationFactory.js';
import { gardenAccessOver } from '../../../../Contexts/Agro/LocationSharing/fixtures/gardenAccess.js';
import { PlantInstanceRepositoryMock } from '../../../../Contexts/Agro/PlantInstances/__mocks__/PlantInstanceRepositoryMock.js';
import {
  buildNext,
  buildRequest,
  buildResponse,
  runWithValidation
} from '../../shared/fixtures/httpFakes.js';

describe('LocationLayoutGetController', () => {
  const sessionUser: UserSessionInfo = {
    id: '11111111-1111-4111-8111-111111111111',
    username: 'gardener',
    email: 'gardener@example.com',
    roles: ['user']
  };

  let locationRepository: LocationRepositoryMock;
  let bedRepository: BedRepositoryMock;
  let plantInstanceRepository: PlantInstanceRepositoryMock;
  let getLocationLayout: GetLocationLayout;
  let controller: LocationLayoutGetController;

  beforeEach(() => {
    locationRepository = new LocationRepositoryMock();
    bedRepository = new BedRepositoryMock();
    plantInstanceRepository = new PlantInstanceRepositoryMock();

    getLocationLayout = new GetLocationLayout({
      gardenAccess: gardenAccessOver({ locationRepository }),
      bedRepository,
      plantInstanceRepository,
      greenhouseRepository: new GreenhouseRepositoryMock()
    });

    controller = new LocationLayoutGetController({
      getLocationLayout
    });
  });

  it('returns 200 with layout representation and strong ETag', async () => {
    const location = LocationFactory.domainBase({
      userId: createUserId(sessionUser.id),
      version: 3
    });
    locationRepository.addToStorage(location);

    const req = buildRequest({ params: { id: location.id } });
    const { res, status, json, set } = buildResponse({
      user: sessionUser
    });
    const next = buildNext();

    await runWithValidation(getLocationLayoutRequest, req, res);
    await controller.run(req, res, next as NextFunction);

    expect(status).toHaveBeenCalledWith(httpStatus.OK);
    expect(set).toHaveBeenCalledWith('ETag', '"3"');
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        location: expect.objectContaining({ id: location.id }) as unknown,
        placedBeds: [],
        unplacedBeds: [],
        greenhouses: []
      })
    );
  });

  const runWithResult = async (
    digest: number
  ): Promise<ReturnType<typeof buildResponse>> => {
    const location = LocationFactory.domainBase({
      userId: createUserId(sessionUser.id),
      version: 7
    });
    const layout = {
      location: { id: location.id, name: location.name, version: 7 },
      placedBeds: [],
      unplacedBeds: [],
      greenhouses: []
    };
    vi.spyOn(getLocationLayout, 'execute').mockResolvedValue({
      layout,
      digest
    });
    const req = buildRequest({ params: { id: location.id } });
    const response = buildResponse({ user: sessionUser });

    await runWithValidation(getLocationLayoutRequest, req, response.res);
    await controller.run(req, response.res, buildNext() as NextFunction);

    return response;
  };

  it('extends the tag with the layout digest and sends only the layout', async () => {
    const { set, json } = await runWithResult(123);

    expect(set).toHaveBeenCalledWith('ETag', '"7-123"');
    expect(json).toHaveBeenCalledWith(
      expect.not.objectContaining({ digest: expect.anything() as unknown })
    );
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ placedBeds: [], unplacedBeds: [] })
    );
  });

  it('tags a layout without beds with the location version alone', async () => {
    const { set } = await runWithResult(0);

    expect(set).toHaveBeenCalledWith('ETag', '"7"');
  });

  it('forwards error to next when location is not found', async () => {
    const req = buildRequest({
      params: { id: '22222222-2222-4222-8222-222222222222' }
    });
    const { res } = buildResponse({
      user: sessionUser
    });
    const next = buildNext();

    await runWithValidation(getLocationLayoutRequest, req, res);
    await controller.run(req, res, next as NextFunction);

    expect(next).toHaveBeenCalledWith(expect.any(DomainNotFoundException));
  });
});
