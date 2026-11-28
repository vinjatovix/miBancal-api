import type { NextFunction, Request, Response } from 'express';
import httpStatus from 'http-status';

import type { GetLocationAnomalyOutlook } from '../../../../Contexts/Agro/Locations/application/useCases/GetLocationAnomalyOutlook.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import { getLocationAnomalyOutlookRequest } from './requestSchemas.js';

export type GetLocationAnomalyOutlookControllerDependencies = {
  getLocationAnomalyOutlook: GetLocationAnomalyOutlook;
};

export class GetLocationAnomalyOutlookController extends HttpController {
  private readonly getLocationAnomalyOutlook: GetLocationAnomalyOutlook;

  constructor({
    getLocationAnomalyOutlook
  }: GetLocationAnomalyOutlookControllerDependencies) {
    super();
    this.getLocationAnomalyOutlook = getLocationAnomalyOutlook;
  }

  protected status(): number {
    return httpStatus.OK;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params } = getValidatedRequest(
        res,
        getLocationAnomalyOutlookRequest
      );
      const user = res.locals.user as UserSessionInfo;

      const outlook = await this.getLocationAnomalyOutlook.execute(
        params.id,
        user.id
      );

      res.status(this.status()).json(outlook);
    } catch (error) {
      next(error);
    }
  };
}
