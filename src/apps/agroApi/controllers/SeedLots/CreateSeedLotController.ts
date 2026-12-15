import { type NextFunction, type Request, type Response } from 'express';
import httpStatus from 'http-status';

import type { CreateSeedLot } from '../../../../Contexts/Agro/SeedLots/application/useCases/CreateSeedLot.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import { setVersionETag } from '../../shared/versionTags.js';
import { createSeedLotRequest } from './requestSchemas.js';
import { toSeedLotResponse } from './seedLotResponse.js';

export type CreateSeedLotControllerDependencies = {
  createSeedLot: CreateSeedLot;
};

export class CreateSeedLotController extends HttpController {
  protected readonly createSeedLot: CreateSeedLot;

  constructor({ createSeedLot }: CreateSeedLotControllerDependencies) {
    super();
    this.createSeedLot = createSeedLot;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { body } = getValidatedRequest(res, createSeedLotRequest);
      const user = res.locals.user as UserSessionInfo;

      const seedLot = await this.createSeedLot.execute(
        { ...body, userId: user.id },
        user.username
      );

      setVersionETag(res, seedLot.version);
      res.status(httpStatus.CREATED).json(toSeedLotResponse(seedLot));
    } catch (error) {
      next(error);
    }
  };
}
