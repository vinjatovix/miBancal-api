import { type NextFunction, type Request, type Response } from 'express';

import type { ListInvitedEmails } from '../../../../Contexts/Agro/LocationSharing/application/useCases/ListInvitedEmails.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import type { AppLogger } from '../../../../Contexts/shared/plugins/logger.plugin.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import { checkPage } from '../../shared/responseValidation.js';
import { listInvitedEmailsRequest } from './requestSchemas.js';
import { invitedEmailResponseSchema } from './responseSchemas.js';

export type ListInvitedEmailsControllerDependencies = {
  listInvitedEmails: ListInvitedEmails;
  logger: AppLogger;
};

export class ListInvitedEmailsController extends HttpController {
  private readonly listInvitedEmails: ListInvitedEmails;
  private readonly logger: AppLogger;

  constructor({
    listInvitedEmails,
    logger
  }: ListInvitedEmailsControllerDependencies) {
    super();
    this.listInvitedEmails = listInvitedEmails;
    this.logger = logger;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params, query } = getValidatedRequest(
        res,
        listInvitedEmailsRequest
      );
      const user = res.locals.user as UserSessionInfo;

      const page = await this.listInvitedEmails.execute(
        params.id,
        user.id,
        query.pagination
      );

      res.status(this.status()).json(
        checkPage(invitedEmailResponseSchema, page, {
          resource: 'InvitedEmail',
          logger: this.logger
        })
      );
    } catch (error) {
      next(error);
    }
  };
}
