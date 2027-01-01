import { beforeEach, describe, expect, it } from '@jest/globals';
import type { NextFunction } from 'express';
import httpStatus from 'http-status';

import { GetLocationAnomalyOutlookController } from '../../../../../src/apps/agroApi/controllers/Locations/GetLocationAnomalyOutlookController.js';
import { getLocationAnomalyOutlookRequest } from '../../../../../src/apps/agroApi/controllers/Locations/requestSchemas.js';
import { GetLocationAnomalyOutlook } from '../../../../../src/Contexts/Agro/Locations/application/useCases/GetLocationAnomalyOutlook.js';
import type { UserSessionInfo } from '../../../../../src/Contexts/Auth/application/index.js';
import { createUserId } from '../../../../../src/Contexts/Auth/domain/UserId.js';
import { DomainNotFoundException } from '../../../../../src/Contexts/shared/domain/errors/index.js';
import { AnomalyReadRepositoryMock } from '../../../../Contexts/Agro/Anomalies/__mocks__/AnomalyReadRepositoryMock.js';
import { RemedySummaryReaderMock } from '../../../../Contexts/Agro/Anomalies/__mocks__/RemedySummaryReaderMock.js';
import { LocationRepositoryMock } from '../../../../Contexts/Agro/Locations/__mocks__/LocationRepositoryMock.js';
import { LocationFactory } from '../../../../Contexts/Agro/Locations/domain/mothers/LocationFactory.js';
import { gardenAccessOver } from '../../../../Contexts/Agro/LocationSharing/fixtures/gardenAccess.js';
import { LivingCropsSetup } from '../../../../Contexts/Agro/PlantInstances/application/useCases/LivingCropsSetup.js';
import { SiteWeatherReaderFake } from '../../../../Contexts/Agro/shared/__mocks__/SiteWeatherReaderFake.js';
import { random } from '../../../../Contexts/shared/fixtures/random.js';
import {
  buildNext,
  buildRequest,
  buildResponse,
  runWithValidation
} from '../../shared/fixtures/httpFakes.js';

describe('GetLocationAnomalyOutlookController', () => {
  const sessionUser: UserSessionInfo = {
    id: random.uuid(),
    username: 'gardener',
    email: 'gardener@example.com',
    roles: ['user']
  };

  let locations: LocationRepositoryMock;
  let controller: GetLocationAnomalyOutlookController;

  beforeEach(() => {
    locations = new LocationRepositoryMock();
    controller = new GetLocationAnomalyOutlookController({
      getLocationAnomalyOutlook: new GetLocationAnomalyOutlook({
        gardenAccess: gardenAccessOver({ locationRepository: locations }),
        anomalyReadRepository: new AnomalyReadRepositoryMock(),
        siteWeatherReader: new SiteWeatherReaderFake(),
        remedySummaryReader: new RemedySummaryReaderMock(),
        listLocationLivingCrops: new LivingCropsSetup(
          createUserId(sessionUser.id)
        ).useCase(),
        clock: () => new Date('2026-06-21T12:00:00.000Z')
      })
    });
  });

  const read = async (locationId: string) => {
    const req = buildRequest({ params: { id: locationId } });
    const response = buildResponse({ user: sessionUser });
    const next = buildNext();

    await runWithValidation(
      getLocationAnomalyOutlookRequest,
      req,
      response.res
    );
    await controller.run(req, response.res, next as NextFunction);

    return { ...response, next };
  };

  it('answers the outlook of the location of the session user', async () => {
    const location = LocationFactory.domainBase({
      userId: createUserId(sessionUser.id)
    });
    locations.addToStorage(location);

    const { status, json } = await read(location.id);

    expect(status).toHaveBeenCalledWith(httpStatus.OK);
    expect(json).toHaveBeenCalledWith({
      status: 'available',
      asOf: '2026-06-21',
      hemisphere: 'north',
      emergenceWindows: [],
      weatherRisks: [],
      cropsWithoutAnomalyList: []
    });
  });

  it('sends no ETag', async () => {
    const location = LocationFactory.domainBase({
      userId: createUserId(sessionUser.id),
      version: 3
    });
    locations.addToStorage(location);

    const { status, set } = await read(location.id);

    expect(status).toHaveBeenCalledWith(httpStatus.OK);
    expect(set).not.toHaveBeenCalledWith('ETag', expect.anything());
  });

  it('forwards a location that is not found to the error handler', async () => {
    const { next } = await read(random.uuid());

    expect(next).toHaveBeenCalledWith(expect.any(DomainNotFoundException));
  });
});
