import { type NextFunction, type Request, type Response } from 'express';

import type { UpdateSeedLot } from '../../../../Contexts/Agro/SeedLots/application/useCases/UpdateSeedLot.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import {
  getExpectedVersions,
  setVersionETag
} from '../../shared/versionTags.js';
import { updateSeedLotRequest } from './requestSchemas.js';
import { toSeedLotResponse } from './seedLotResponse.js';

export type UpdateSeedLotControllerDependencies = {
  updateSeedLot: UpdateSeedLot;
};

export class UpdateSeedLotController extends HttpController {
  protected readonly updateSeedLot: UpdateSeedLot;

  constructor({ updateSeedLot }: UpdateSeedLotControllerDependencies) {
    super();
    this.updateSeedLot = updateSeedLot;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params, body } = getValidatedRequest(res, updateSeedLotRequest);
      const user = res.locals.user as UserSessionInfo;

      const seedLot = await this.updateSeedLot.execute(
        { ...body, id: params.id, userId: user.id },
        user.username,
        getExpectedVersions(res)
      );

      setVersionETag(res, seedLot.version);
      res.status(this.status()).json(toSeedLotResponse(seedLot));
    } catch (error) {
      next(error);
    }
  };
}
