import { type NextFunction, type Request, type Response } from 'express';

import type { UpdateGreenhouse } from '../../../../Contexts/Agro/Greenhouses/application/useCases/UpdateGreenhouse.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import {
  getExpectedVersions,
  setVersionETag
} from '../../shared/versionTags.js';
import { toGreenhouseResponse } from './greenhouseResponse.js';
import { updateGreenhouseRequest } from './requestSchemas.js';

export type UpdateGreenhouseControllerDependencies = {
  updateGreenhouse: UpdateGreenhouse;
};

export class UpdateGreenhouseController extends HttpController {
  protected readonly updateGreenhouse: UpdateGreenhouse;

  constructor({ updateGreenhouse }: UpdateGreenhouseControllerDependencies) {
    super();
    this.updateGreenhouse = updateGreenhouse;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params, body } = getValidatedRequest(
        res,
        updateGreenhouseRequest
      );
      const user = res.locals.user as UserSessionInfo;

      const greenhouse = await this.updateGreenhouse.execute(
        { ...body, ...params, userId: user.id },
        user.username,
        getExpectedVersions(res)
      );

      setVersionETag(res, greenhouse.version);
      res.status(this.status()).json(toGreenhouseResponse(greenhouse));
    } catch (error) {
      next(error);
    }
  };
}
