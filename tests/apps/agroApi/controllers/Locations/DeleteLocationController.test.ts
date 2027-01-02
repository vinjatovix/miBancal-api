import type { NextFunction } from 'express';

import { DeleteLocationController } from '../../../../../src/apps/agroApi/controllers/Locations/DeleteLocationController.js';
import { deleteLocationRequest } from '../../../../../src/apps/agroApi/controllers/Locations/requestSchemas.js';
import { storeExpectedVersions } from '../../../../../src/apps/agroApi/shared/versionTags.js';
import type { DeleteLocation } from '../../../../../src/Contexts/Agro/Locations/application/useCases/DeleteLocation.js';
import type { UserSessionInfo } from '../../../../../src/Contexts/Auth/application/index.js';
import {
  buildNext,
  buildRequest,
  buildResponse,
  runWithValidation
} from '../../shared/fixtures/httpFakes.js';

const LOCATION_ID = '0192e200-0000-7000-8000-000000000001';

describe('DeleteLocationController', () => {
  const user: UserSessionInfo = {
    id: '0192e200-0000-7000-8000-000000000002',
    username: 'grower',
    email: 'grower@example.com',
    roles: ['user']
  };
  const execute =
    vi.fn<(...args: Parameters<DeleteLocation['execute']>) => Promise<void>>();
  const controller = new DeleteLocationController({
    deleteLocation: { execute } as unknown as DeleteLocation
  });

  const runController = async () => {
    const req = buildRequest({ params: { id: LOCATION_ID } });
    const response = buildResponse();
    response.res.locals.user = user;
    storeExpectedVersions(response.res, [1]);
    const next = buildNext();

    await runWithValidation(deleteLocationRequest, req, response.res);
    await controller.run(req, response.res, next as NextFunction);

    return { ...response, next };
  };

  beforeEach(() => {
    execute.mockReset();
  });

  it('answers 204 No Content after deleting the location for the session user', async () => {
    execute.mockResolvedValue(undefined);

    const { status, end, next } = await runController();

    expect(status).toHaveBeenCalledWith(204);
    expect(end).toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
    expect(execute).toHaveBeenCalledWith(
      LOCATION_ID,
      user.id,
      user.username,
      [1]
    );
  });

  it('forwards error to next when use case fails', async () => {
    const error = new Error('Deletion failure');
    execute.mockRejectedValue(error);

    const { next } = await runController();

    expect(next).toHaveBeenCalledWith(error);
  });
});
