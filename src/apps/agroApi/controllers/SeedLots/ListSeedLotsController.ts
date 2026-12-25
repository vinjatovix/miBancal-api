import { type NextFunction, type Request, type Response } from 'express';

import type { ListSeedLots } from '../../../../Contexts/Agro/SeedLots/application/useCases/ListSeedLots.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import type { AppLogger } from '../../../../Contexts/shared/plugins/logger.plugin.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import { checkPage } from '../../shared/responseValidation.js';
import { listSeedLotsRequest } from './requestSchemas.js';
import { seedLotResponseSchema } from './responseSchemas.js';
import { toSeedLotResponse } from './seedLotResponse.js';

export type ListSeedLotsControllerDependencies = {
  listSeedLots: ListSeedLots;
  logger: AppLogger;
};

export class ListSeedLotsController extends HttpController {
  protected readonly listSeedLots: ListSeedLots;
  private readonly logger: AppLogger;

  constructor({ listSeedLots, logger }: ListSeedLotsControllerDependencies) {
    super();
    this.listSeedLots = listSeedLots;
    this.logger = logger;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { query } = getValidatedRequest(res, listSeedLotsRequest);
      const user = res.locals.user as UserSessionInfo;

      const { locationId, ...filter } = query.filter ?? {};
      const page = await this.listSeedLots.execute(user.id, {
        filter,
        ...(locationId?.eq !== undefined && { locationId: locationId.eq }),
        ...(query.sort && { sort: query.sort }),
        pagination: query.pagination
      });

      res.status(this.status()).json(
        checkPage(
          seedLotResponseSchema,
          {
            data: page.data.map(toSeedLotResponse),
            pagination: page.pagination
          },
          { resource: 'SeedLot', logger: this.logger }
        )
      );
    } catch (error) {
      next(error);
    }
  };
}
