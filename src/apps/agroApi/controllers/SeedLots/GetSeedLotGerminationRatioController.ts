import { type NextFunction, type Request, type Response } from 'express';

import type { GetSeedLotGerminationRatio } from '../../../../Contexts/Agro/SeedLots/application/useCases/GetSeedLotGerminationRatio.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import type { AppLogger } from '../../../../Contexts/shared/plugins/logger.plugin.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import { checkResponse } from '../../shared/responseValidation.js';
import { getSeedLotGerminationRatioRequest } from './requestSchemas.js';
import { seedLotGerminationRatioResponseSchema } from './responseSchemas.js';

export type GetSeedLotGerminationRatioControllerDependencies = {
  getSeedLotGerminationRatio: GetSeedLotGerminationRatio;
  logger: AppLogger;
};

// Computed on every read from the lot's crops, which change without the lot
// changing version: no ETag could tell a client the ratio is still current.
export class GetSeedLotGerminationRatioController extends HttpController {
  protected readonly getSeedLotGerminationRatio: GetSeedLotGerminationRatio;
  private readonly logger: AppLogger;

  constructor({
    getSeedLotGerminationRatio,
    logger
  }: GetSeedLotGerminationRatioControllerDependencies) {
    super();
    this.getSeedLotGerminationRatio = getSeedLotGerminationRatio;
    this.logger = logger;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params, query } = getValidatedRequest(
        res,
        getSeedLotGerminationRatioRequest
      );
      const user = res.locals.user as UserSessionInfo;

      const ratio = await this.getSeedLotGerminationRatio.execute(
        { id: params.id, withHoles: query.include?.includes('holes') === true },
        user.id
      );

      res.status(this.status()).json(
        checkResponse(seedLotGerminationRatioResponseSchema, ratio, {
          resource: 'SeedLotGerminationRatio',
          logger: this.logger,
          id: ratio.seedLotId
        })
      );
    } catch (error) {
      next(error);
    }
  };
}
