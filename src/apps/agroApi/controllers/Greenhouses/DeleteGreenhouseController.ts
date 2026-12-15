import { type NextFunction, type Request, type Response } from 'express';
import httpStatus from 'http-status';

import type { DeleteGreenhouse } from '../../../../Contexts/Agro/Greenhouses/application/useCases/DeleteGreenhouse.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import { getExpectedVersions } from '../../shared/versionTags.js';
import { deleteGreenhouseRequest } from './requestSchemas.js';

export type DeleteGreenhouseControllerDependencies = {
  deleteGreenhouse: DeleteGreenhouse;
};

export class DeleteGreenhouseController extends HttpController {
  protected readonly deleteGreenhouse: DeleteGreenhouse;

  constructor({ deleteGreenhouse }: DeleteGreenhouseControllerDependencies) {
    super();
    this.deleteGreenhouse = deleteGreenhouse;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params } = getValidatedRequest(res, deleteGreenhouseRequest);
      const user = res.locals.user as UserSessionInfo;

      await this.deleteGreenhouse.execute(
        { ...params, userId: user.id },
        user.username,
        getExpectedVersions(res)
      );

      res.status(httpStatus.NO_CONTENT).end();
    } catch (error) {
      next(error);
    }
  };
}
