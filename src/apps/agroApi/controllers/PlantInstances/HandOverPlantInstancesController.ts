import { type NextFunction, type Request, type Response } from 'express';
import httpStatus from 'http-status';

import type { HandOverPlantInstances } from '../../../../Contexts/Agro/PlantInstances/application/useCases/HandOverPlantInstances.js';
import { plantInstanceDomainMapper } from '../../../../Contexts/Agro/PlantInstances/mappers/plantInstanceDomainMapper.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import { handOverPlantInstancesRequest } from './requestSchemas.js';

export type HandOverPlantInstancesControllerDependencies = {
  handOverPlantInstances: HandOverPlantInstances;
};

export class HandOverPlantInstancesController extends HttpController {
  protected readonly handOverPlantInstances: HandOverPlantInstances;

  constructor({
    handOverPlantInstances
  }: HandOverPlantInstancesControllerDependencies) {
    super();
    this.handOverPlantInstances = handOverPlantInstances;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { body: dto } = getValidatedRequest(
        res,
        handOverPlantInstancesRequest
      );
      const user = res.locals.user as UserSessionInfo;

      const instances = await this.handOverPlantInstances.execute(dto, user);
      const response = instances.map((instance) =>
        plantInstanceDomainMapper.toPrimitives(instance)
      );

      res.status(httpStatus.CREATED).json(response);
    } catch (error) {
      next(error);
    }
  };
}
