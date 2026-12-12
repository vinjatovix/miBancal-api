import { type NextFunction, type Request, type Response } from 'express';

import type { ListPlantInstances } from '../../../../Contexts/Agro/PlantInstances/application/useCases/ListPlantInstances.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import {
  includesThermalProgress,
  toPlantInstanceResponse
} from './plantInstanceResponse.js';
import { listPlantInstancesRequest } from './requestSchemas.js';

export type ListPlantInstancesControllerDependencies = {
  listPlantInstances: ListPlantInstances;
};

export class ListPlantInstancesController extends HttpController {
  protected readonly listPlantInstances: ListPlantInstances;

  constructor({
    listPlantInstances
  }: ListPlantInstancesControllerDependencies) {
    super();
    this.listPlantInstances = listPlantInstances;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { query } = getValidatedRequest(res, listPlantInstancesRequest);
      const user = res.locals.user as UserSessionInfo;
      const { filter, sort, pagination } = query;

      const result = await this.listPlantInstances.execute(
        {
          filter,
          sort,
          pagination,
          includeThermalProgress: includesThermalProgress(query)
        },
        user
      );

      res.status(this.status()).json({
        data: result.data.map(toPlantInstanceResponse),
        pagination: result.pagination
      });
    } catch (error) {
      next(error);
    }
  };
}
