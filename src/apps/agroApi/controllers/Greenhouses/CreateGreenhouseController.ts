import { type NextFunction, type Request, type Response } from 'express';
import httpStatus from 'http-status';

import type { CreateGreenhouse } from '../../../../Contexts/Agro/Greenhouses/application/useCases/CreateGreenhouse.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { API_PREFIXES } from '../../routes/shared/apiPrefixes.js';
import { HttpController } from '../../shared/HttpController.js';
import { setVersionETag } from '../../shared/versionTags.js';
import { toGreenhouseResponse } from './greenhouseResponse.js';
import { createGreenhouseRequest } from './requestSchemas.js';

export type CreateGreenhouseControllerDependencies = {
  createGreenhouse: CreateGreenhouse;
};

export class CreateGreenhouseController extends HttpController {
  protected readonly createGreenhouse: CreateGreenhouse;

  constructor({ createGreenhouse }: CreateGreenhouseControllerDependencies) {
    super();
    this.createGreenhouse = createGreenhouse;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params, body } = getValidatedRequest(
        res,
        createGreenhouseRequest
      );
      const user = res.locals.user as UserSessionInfo;

      const greenhouse = await this.createGreenhouse.execute(
        { ...body, locationId: params.locationId, userId: user.id },
        user.username
      );

      setVersionETag(res, greenhouse.version);
      res
        .location(
          `${API_PREFIXES.locations}/${greenhouse.locationId}/greenhouses/${greenhouse.id}`
        )
        .status(httpStatus.CREATED)
        .json(toGreenhouseResponse(greenhouse));
    } catch (error) {
      next(error);
    }
  };
}
