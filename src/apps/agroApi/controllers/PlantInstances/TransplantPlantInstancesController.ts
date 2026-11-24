import { type NextFunction, type Request, type Response } from 'express';
import httpStatus from 'http-status';

import type { TransplantPlantInstances } from '../../../../Contexts/Agro/PlantInstances/application/useCases/TransplantPlantInstances.js';
import { plantInstanceDomainMapper } from '../../../../Contexts/Agro/PlantInstances/mappers/plantInstanceDomainMapper.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import { transplantPlantInstancesRequest } from './requestSchemas.js';

export type TransplantPlantInstancesControllerDependencies = {
  transplantPlantInstances: TransplantPlantInstances;
};

export class TransplantPlantInstancesController extends HttpController {
  protected readonly transplantPlantInstances: TransplantPlantInstances;

  constructor({
    transplantPlantInstances
  }: TransplantPlantInstancesControllerDependencies) {
    super();
    this.transplantPlantInstances = transplantPlantInstances;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { body: dto } = getValidatedRequest(
        res,
        transplantPlantInstancesRequest
      );
      const user = res.locals.user as UserSessionInfo;

      const instances = await this.transplantPlantInstances.execute(dto, user);
      const response = instances.map((instance) =>
        plantInstanceDomainMapper.toPrimitives(instance)
      );

      res.status(httpStatus.OK).json(response);
    } catch (error) {
      next(error);
    }
  };
}
