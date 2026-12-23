import { type NextFunction, type Request, type Response } from 'express';
import httpStatus from 'http-status';

import type { InviteToLocation } from '../../../../Contexts/Agro/LocationSharing/application/useCases/InviteToLocation.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import { inviteToLocationRequest } from './requestSchemas.js';

export const INVITATION_NOTICE =
  'The invitation only arrives if this email has an active account.';

export type InviteToLocationControllerDependencies = {
  inviteToLocation: InviteToLocation;
};

export class InviteToLocationController extends HttpController {
  private readonly inviteToLocation: InviteToLocation;

  constructor({ inviteToLocation }: InviteToLocationControllerDependencies) {
    super();
    this.inviteToLocation = inviteToLocation;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params, body } = getValidatedRequest(
        res,
        inviteToLocationRequest
      );
      const user = res.locals.user as UserSessionInfo;

      const invitedEmail = await this.inviteToLocation.execute(
        { locationId: params.id, email: body.email },
        user
      );

      res
        .status(httpStatus.ACCEPTED)
        .json({ ...invitedEmail, notice: INVITATION_NOTICE });
    } catch (error) {
      next(error);
    }
  };
}
