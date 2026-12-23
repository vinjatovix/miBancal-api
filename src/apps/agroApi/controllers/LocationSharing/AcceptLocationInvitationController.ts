import { type NextFunction, type Request, type Response } from 'express';

import type { AcceptLocationInvitation } from '../../../../Contexts/Agro/LocationSharing/application/useCases/AcceptLocationInvitation.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import { answerInvitationRequest } from './requestSchemas.js';

export type AcceptLocationInvitationControllerDependencies = {
  acceptLocationInvitation: AcceptLocationInvitation;
};

export class AcceptLocationInvitationController extends HttpController {
  private readonly acceptLocationInvitation: AcceptLocationInvitation;

  constructor({
    acceptLocationInvitation
  }: AcceptLocationInvitationControllerDependencies) {
    super();
    this.acceptLocationInvitation = acceptLocationInvitation;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params } = getValidatedRequest(res, answerInvitationRequest);
      const user = res.locals.user as UserSessionInfo;

      const { locationId, permission, since } =
        await this.acceptLocationInvitation.execute(params.id, user.id);

      res.status(this.status()).json({ locationId, permission, since });
    } catch (error) {
      next(error);
    }
  };
}
