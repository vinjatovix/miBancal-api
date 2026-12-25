import { type NextFunction, type Request, type Response } from 'express';
import httpStatus from 'http-status';

import type { LeaveLocation } from '../../../../Contexts/Agro/LocationSharing/application/useCases/LeaveLocation.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import { leaveLocationRequest } from './requestSchemas.js';

export type LeaveLocationControllerDependencies = {
  leaveLocation: LeaveLocation;
};

export class LeaveLocationController extends HttpController {
  private readonly leaveLocation: LeaveLocation;

  constructor({ leaveLocation }: LeaveLocationControllerDependencies) {
    super();
    this.leaveLocation = leaveLocation;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params } = getValidatedRequest(res, leaveLocationRequest);
      const user = res.locals.user as UserSessionInfo;

      await this.leaveLocation.execute(params.id, user.id);

      res.status(httpStatus.NO_CONTENT).end();
    } catch (error) {
      next(error);
    }
  };
}
