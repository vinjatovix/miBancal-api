import { type NextFunction, type Request, type Response } from 'express';

import type { ListGreenhouses } from '../../../../Contexts/Agro/Greenhouses/application/useCases/ListGreenhouses.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import type { AppLogger } from '../../../../Contexts/shared/plugins/logger.plugin.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import { checkPage } from '../../shared/responseValidation.js';
import { toGreenhouseResponse } from './greenhouseResponse.js';
import { listGreenhousesRequest } from './requestSchemas.js';
import { greenhouseResponseSchema } from './responseSchemas.js';

export type ListGreenhousesControllerDependencies = {
  listGreenhouses: ListGreenhouses;
  logger: AppLogger;
};

export class ListGreenhousesController extends HttpController {
  protected readonly listGreenhouses: ListGreenhouses;
  private readonly logger: AppLogger;

  constructor({
    listGreenhouses,
    logger
  }: ListGreenhousesControllerDependencies) {
    super();
    this.listGreenhouses = listGreenhouses;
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
        listGreenhousesRequest
      );
      const user = res.locals.user as UserSessionInfo;

      const page = await this.listGreenhouses.execute(
        params.locationId,
        user.id,
        {
          ...(query.sort && { sort: query.sort }),
          pagination: query.pagination
        }
      );

      res.status(this.status()).json(
        checkPage(
          greenhouseResponseSchema,
          {
            data: page.data.map(toGreenhouseResponse),
            pagination: page.pagination
          },
          { resource: 'Greenhouse', logger: this.logger }
        )
      );
    } catch (error) {
      next(error);
    }
  };
}
