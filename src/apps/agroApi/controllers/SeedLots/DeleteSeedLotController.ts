import { type NextFunction, type Request, type Response } from 'express';
import httpStatus from 'http-status';

import type { DeleteSeedLot } from '../../../../Contexts/Agro/SeedLots/application/useCases/DeleteSeedLot.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import { getExpectedVersions } from '../../shared/versionTags.js';
import { deleteSeedLotRequest } from './requestSchemas.js';

export type DeleteSeedLotControllerDependencies = {
  deleteSeedLot: DeleteSeedLot;
};

export class DeleteSeedLotController extends HttpController {
  protected readonly deleteSeedLot: DeleteSeedLot;

  constructor({ deleteSeedLot }: DeleteSeedLotControllerDependencies) {
    super();
    this.deleteSeedLot = deleteSeedLot;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params } = getValidatedRequest(res, deleteSeedLotRequest);
      const user = res.locals.user as UserSessionInfo;

      await this.deleteSeedLot.execute(
        params.id,
        user.id,
        user.username,
        getExpectedVersions(res)
      );

      res.status(httpStatus.NO_CONTENT).end();
    } catch (error) {
      next(error);
    }
  };
}
