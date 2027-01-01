import type { NextFunction, Request, Response } from 'express';

import type { CorrectReminderCompletion } from '../../../../Contexts/Agro/Reminders/application/useCases/CorrectReminderCompletion.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import type { AppLogger } from '../../../../Contexts/shared/plugins/logger.plugin.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import { checkResponse } from '../../shared/responseValidation.js';
import { getExpectedVersions } from '../../shared/versionTags.js';
import { toCompletedReminderResponse } from './reminderResponse.js';
import { completeReminderRequest } from './requestSchemas.js';
import { completedReminderResponseSchema } from './responseSchemas.js';

export type CorrectReminderCompletionControllerDependencies = {
  correctReminderCompletion: CorrectReminderCompletion;
  logger: AppLogger;
};

export class CorrectReminderCompletionController extends HttpController {
  private readonly correctReminderCompletion: CorrectReminderCompletion;
  private readonly logger: AppLogger;

  constructor({
    correctReminderCompletion,
    logger
  }: CorrectReminderCompletionControllerDependencies) {
    super();
    this.correctReminderCompletion = correctReminderCompletion;
    this.logger = logger;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params, body } = getValidatedRequest(
        res,
        completeReminderRequest
      );
      const user = res.locals.user as UserSessionInfo;

      const corrected = await this.correctReminderCompletion.execute(
        {
          ...body,
          id: params.id,
          userId: user.id,
          username: user.username
        },
        getExpectedVersions(res)
      );

      res.status(this.status()).json(
        checkResponse(
          completedReminderResponseSchema,
          toCompletedReminderResponse(corrected),
          {
            resource: 'CompletedReminder',
            id: corrected.reminder.id,
            logger: this.logger
          }
        )
      );
    } catch (error) {
      next(error);
    }
  };
}
