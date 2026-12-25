import { type NextFunction, type Request, type Response } from 'express';
import httpStatus from 'http-status';

import type { DeclineLocationInvitation } from '../../../../Contexts/Agro/LocationSharing/application/useCases/DeclineLocationInvitation.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import { answerInvitationRequest } from './requestSchemas.js';

export type DeclineLocationInvitationControllerDependencies = {
  declineLocationInvitation: DeclineLocationInvitation;
};

export class DeclineLocationInvitationController extends HttpController {
  private readonly declineLocationInvitation: DeclineLocationInvitation;

  constructor({
    declineLocationInvitation
  }: DeclineLocationInvitationControllerDependencies) {
    super();
    this.declineLocationInvitation = declineLocationInvitation;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params } = getValidatedRequest(res, answerInvitationRequest);
      const user = res.locals.user as UserSessionInfo;

      await this.declineLocationInvitation.execute(params.id, user.id);

      res.status(httpStatus.NO_CONTENT).end();
    } catch (error) {
      next(error);
    }
  };
}
