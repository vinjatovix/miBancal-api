import { type NextFunction, type Request, type Response } from 'express';

import type { GetSeedLotById } from '../../../../Contexts/Agro/SeedLots/application/useCases/GetSeedLotById.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import { setVersionETag } from '../../shared/versionTags.js';
import { getSeedLotByIdRequest } from './requestSchemas.js';
import { toSeedLotResponse } from './seedLotResponse.js';

export type GetSeedLotByIdControllerDependencies = {
  getSeedLotById: GetSeedLotById;
};

export class GetSeedLotByIdController extends HttpController {
  protected readonly getSeedLotById: GetSeedLotById;

  constructor({ getSeedLotById }: GetSeedLotByIdControllerDependencies) {
    super();
    this.getSeedLotById = getSeedLotById;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params } = getValidatedRequest(res, getSeedLotByIdRequest);
      const user = res.locals.user as UserSessionInfo;

      const seedLot = await this.getSeedLotById.execute(params.id, user.id);

      setVersionETag(res, seedLot.version);
      res.status(this.status()).json(toSeedLotResponse(seedLot));
    } catch (error) {
      next(error);
    }
  };
}
