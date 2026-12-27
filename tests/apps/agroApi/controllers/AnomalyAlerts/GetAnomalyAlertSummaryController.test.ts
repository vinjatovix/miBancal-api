import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { NextFunction } from 'express';
import httpStatus from 'http-status';

import { GetAnomalyAlertSummaryController } from '../../../../../src/apps/agroApi/controllers/AnomalyAlerts/GetAnomalyAlertSummaryController.js';
import { getAnomalyAlertSummaryRequest } from '../../../../../src/apps/agroApi/controllers/AnomalyAlerts/requestSchemas.js';
import { GetAnomalyAlertSummary } from '../../../../../src/Contexts/Agro/Locations/application/useCases/GetAnomalyAlertSummary.js';
import type { UserSessionInfo } from '../../../../../src/Contexts/Auth/application/index.js';
import { createUserId } from '../../../../../src/Contexts/Auth/domain/UserId.js';
import { DomainNotFoundException } from '../../../../../src/Contexts/shared/domain/errors/index.js';
import { AnomalyReadRepositoryMock } from '../../../../Contexts/Agro/Anomalies/__mocks__/AnomalyReadRepositoryMock.js';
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

describe('GetAnomalyAlertSummaryController', () => {
  const sessionUser: UserSessionInfo = {
    id: random.uuid(),
    username: 'gardener',
    email: 'gardener@example.com',
    roles: ['user']
  };

  let locations: LocationRepositoryMock;
  let controller: GetAnomalyAlertSummaryController;

  beforeEach(() => {
    locations = new LocationRepositoryMock();
    controller = new GetAnomalyAlertSummaryController({
      getAnomalyAlertSummary: new GetAnomalyAlertSummary({
        locationRepository: locations,
        gardenAccess: gardenAccessOver({ locationRepository: locations }),
        anomalyReadRepository: new AnomalyReadRepositoryMock(),
        siteWeatherReader: new SiteWeatherReaderFake(),
        listLocationLivingCrops: new LivingCropsSetup(
          createUserId(sessionUser.id)
        ).useCase(),
        clock: () => new Date('2026-06-21T12:00:00.000Z')
      })
    });
  });

  const read = async () => {
    const req = buildRequest({});
    const response = buildResponse({ user: sessionUser });
    const next = buildNext();

    await runWithValidation(getAnomalyAlertSummaryRequest, req, response.res);
    await controller.run(req, response.res, next as NextFunction);

    return { ...response, next };
  };

  it('answers the alert summary of the locations of the session user', async () => {
    const location = LocationFactory.domainBase({
      userId: createUserId(sessionUser.id)
    });
    locations.addToStorage(location);
    locations.addToStorage(LocationFactory.domainBase());

    const { status, json, set } = await read();

    expect(status).toHaveBeenCalledWith(httpStatus.OK);
    expect(json).toHaveBeenCalledWith({
      totals: { now: 0, soon: 0 },
      locations: [
        {
          locationId: location.id,
          permission: 'owner',
          status: 'available',
          now: 0,
          soon: 0
        }
      ]
    });
    expect(set).not.toHaveBeenCalledWith('ETag', expect.anything());
  });

  it('forwards a failed read to the error handler', async () => {
    const failure = new DomainNotFoundException();
    jest.spyOn(locations, 'findAllOwnedOrShared').mockRejectedValue(failure);

    const { next } = await read();

    expect(next).toHaveBeenCalledWith(failure);
  });
});
