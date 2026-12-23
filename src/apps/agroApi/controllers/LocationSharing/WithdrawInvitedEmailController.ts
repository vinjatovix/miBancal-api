import { type NextFunction, type Request, type Response } from 'express';
import httpStatus from 'http-status';

import type { WithdrawInvitedEmail } from '../../../../Contexts/Agro/LocationSharing/application/useCases/WithdrawInvitedEmail.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import { withdrawInvitedEmailRequest } from './requestSchemas.js';

export type WithdrawInvitedEmailControllerDependencies = {
  withdrawInvitedEmail: WithdrawInvitedEmail;
};

export class WithdrawInvitedEmailController extends HttpController {
  private readonly withdrawInvitedEmail: WithdrawInvitedEmail;

  constructor({
    withdrawInvitedEmail
  }: WithdrawInvitedEmailControllerDependencies) {
    super();
    this.withdrawInvitedEmail = withdrawInvitedEmail;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params } = getValidatedRequest(res, withdrawInvitedEmailRequest);
      const user = res.locals.user as UserSessionInfo;

      await this.withdrawInvitedEmail.execute(
        params.id,
        params.invitedEmailId,
        user.id
      );

      res.status(httpStatus.NO_CONTENT).end();
    } catch (error) {
      next(error);
    }
  };
}
