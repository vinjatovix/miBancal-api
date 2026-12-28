import { type NextFunction, type Request, type Response } from 'express';
import httpStatus from 'http-status';

import type { HandOverBed } from '../../../../Contexts/Agro/Beds/application/useCases/HandOverBed.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import {
  getExpectedVersions,
  setVersionETag
} from '../../shared/versionTags.js';
import { toBedResponse } from './bedResponse.js';
import { handOverBedRequest } from './requestSchemas.js';

export type HandOverBedControllerDependencies = {
  handOverBed: HandOverBed;
};

export class HandOverBedController extends HttpController {
  protected readonly handOverBed: HandOverBed;

  constructor({ handOverBed }: HandOverBedControllerDependencies) {
    super();
    this.handOverBed = handOverBed;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params, body: dto } = getValidatedRequest(
        res,
        handOverBedRequest
      );
      const user = res.locals.user as UserSessionInfo;

      const bedWithCrops = await this.handOverBed.execute(
        { ...dto, id: params.id },
        user,
        getExpectedVersions(res)
      );

      const response = toBedResponse(bedWithCrops);

      setVersionETag(res, response.version);
      res.status(httpStatus.CREATED).json(response);
    } catch (error) {
      next(error);
    }
  };
}
