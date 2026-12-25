import { type NextFunction, type Request, type Response } from 'express';

import type { ListReceivedInvitations } from '../../../../Contexts/Agro/LocationSharing/application/useCases/ListReceivedInvitations.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import type { AppLogger } from '../../../../Contexts/shared/plugins/logger.plugin.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import { checkPage } from '../../shared/responseValidation.js';
import { listReceivedInvitationsRequest } from './requestSchemas.js';
import { receivedInvitationResponseSchema } from './responseSchemas.js';

export type ListReceivedInvitationsControllerDependencies = {
  listReceivedInvitations: ListReceivedInvitations;
  logger: AppLogger;
};

export class ListReceivedInvitationsController extends HttpController {
  private readonly listReceivedInvitations: ListReceivedInvitations;
  private readonly logger: AppLogger;

  constructor({
    listReceivedInvitations,
    logger
  }: ListReceivedInvitationsControllerDependencies) {
    super();
    this.listReceivedInvitations = listReceivedInvitations;
    this.logger = logger;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { query } = getValidatedRequest(
        res,
        listReceivedInvitationsRequest
      );
      const user = res.locals.user as UserSessionInfo;

      const page = await this.listReceivedInvitations.execute(
        user.id,
        query.pagination
      );

      res.status(this.status()).json(
        checkPage(receivedInvitationResponseSchema, page, {
          resource: 'LocationInvitation',
          logger: this.logger
        })
      );
    } catch (error) {
      next(error);
    }
  };
}
