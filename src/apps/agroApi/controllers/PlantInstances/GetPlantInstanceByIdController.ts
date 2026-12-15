import { type NextFunction, type Request, type Response } from 'express';

import type { GetPlantInstanceById } from '../../../../Contexts/Agro/PlantInstances/application/useCases/GetPlantInstanceById.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import {
  isFullRepresentation,
  setVersionETag
} from '../../shared/versionTags.js';
import {
  includesThermalProgress,
  toPlantInstanceResponse
} from './plantInstanceResponse.js';
import { getPlantInstanceByIdRequest } from './requestSchemas.js';

export type GetPlantInstanceByIdControllerDependencies = {
  getPlantInstanceById: GetPlantInstanceById;
};

export class GetPlantInstanceByIdController extends HttpController {
  protected readonly getPlantInstanceById: GetPlantInstanceById;

  constructor({
    getPlantInstanceById
  }: GetPlantInstanceByIdControllerDependencies) {
    super();
    this.getPlantInstanceById = getPlantInstanceById;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params, query } = getValidatedRequest(
        res,
        getPlantInstanceByIdRequest
      );
      const user = res.locals.user as UserSessionInfo;

      const read = await this.getPlantInstanceById.execute(params.id, user, {
        includeThermalProgress: includesThermalProgress(query)
      });
      const response = toPlantInstanceResponse(read);

      if (isFullRepresentation(query)) {
        setVersionETag(res, response.version);
      }
      res.status(this.status()).json(response);
    } catch (error) {
      next(error);
    }
  };
}
