import type { NextFunction, Request, Response } from 'express';
import httpStatus from 'http-status';

import type { GetAnomalyAlertSummary } from '../../../../Contexts/Agro/Locations/application/useCases/GetAnomalyAlertSummary.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import { getAnomalyAlertSummaryRequest } from './requestSchemas.js';

export type GetAnomalyAlertSummaryControllerDependencies = {
  getAnomalyAlertSummary: GetAnomalyAlertSummary;
};

export class GetAnomalyAlertSummaryController extends HttpController {
  private readonly getAnomalyAlertSummary: GetAnomalyAlertSummary;

  constructor({
    getAnomalyAlertSummary
  }: GetAnomalyAlertSummaryControllerDependencies) {
    super();
    this.getAnomalyAlertSummary = getAnomalyAlertSummary;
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
      getValidatedRequest(res, getAnomalyAlertSummaryRequest);
      const user = res.locals.user as UserSessionInfo;

      const summary = await this.getAnomalyAlertSummary.execute(user.id);

      res.status(this.status()).json(summary);
    } catch (error) {
      next(error);
    }
  };
}
