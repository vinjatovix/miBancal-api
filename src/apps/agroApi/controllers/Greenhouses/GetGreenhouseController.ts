import { type NextFunction, type Request, type Response } from 'express';

import type { GetGreenhouse } from '../../../../Contexts/Agro/Greenhouses/application/useCases/GetGreenhouse.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import { setVersionETag } from '../../shared/versionTags.js';
import { toGreenhouseResponse } from './greenhouseResponse.js';
import { getGreenhouseRequest } from './requestSchemas.js';

export type GetGreenhouseControllerDependencies = {
  getGreenhouse: GetGreenhouse;
};

export class GetGreenhouseController extends HttpController {
  protected readonly getGreenhouse: GetGreenhouse;

  constructor({ getGreenhouse }: GetGreenhouseControllerDependencies) {
    super();
    this.getGreenhouse = getGreenhouse;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params } = getValidatedRequest(res, getGreenhouseRequest);
      const user = res.locals.user as UserSessionInfo;

      const greenhouse = await this.getGreenhouse.execute({
        ...params,
        userId: user.id
      });

      setVersionETag(res, greenhouse.version);
      res.status(this.status()).json(toGreenhouseResponse(greenhouse));
    } catch (error) {
      next(error);
    }
  };
}
