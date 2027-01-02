import type { NextFunction, Request, Response } from 'express';

import type { GetReminderCompletion } from '../../../../Contexts/Agro/Reminders/application/useCases/GetReminderCompletion.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import type { AppLogger } from '../../../../Contexts/shared/plugins/logger.plugin.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import { checkResponse } from '../../shared/responseValidation.js';
import { toReminderCompletionResponse } from './reminderResponse.js';
import { getReminderCompletionRequest } from './requestSchemas.js';
import { reminderCompletionResponseSchema } from './responseSchemas.js';

export type GetReminderCompletionControllerDependencies = {
  getReminderCompletion: GetReminderCompletion;
  logger: AppLogger;
};

export class GetReminderCompletionController extends HttpController {
  private readonly getReminderCompletion: GetReminderCompletion;
  private readonly logger: AppLogger;

  constructor({
    getReminderCompletion,
    logger
  }: GetReminderCompletionControllerDependencies) {
    super();
    this.getReminderCompletion = getReminderCompletion;
    this.logger = logger;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params } = getValidatedRequest(res, getReminderCompletionRequest);
      const user = res.locals.user as UserSessionInfo;

      const completion = await this.getReminderCompletion.execute({
        id: params.id,
        userId: user.id,
        username: user.username
      });

      res.status(this.status()).json(
        checkResponse(
          reminderCompletionResponseSchema,
          toReminderCompletionResponse(completion),
          {
            resource: 'ReminderCompletion',
            id: params.id,
            logger: this.logger
          }
        )
      );
    } catch (error) {
      next(error);
    }
  };
}
