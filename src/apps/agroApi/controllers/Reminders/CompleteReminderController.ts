import type { NextFunction, Request, Response } from 'express';

import type { CompleteReminder } from '../../../../Contexts/Agro/Reminders/application/useCases/CompleteReminder.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import type { AppLogger } from '../../../../Contexts/shared/plugins/logger.plugin.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import { checkResponse } from '../../shared/responseValidation.js';
import { getExpectedVersions } from '../../shared/versionTags.js';
import { toCompletedReminderResponse } from './reminderResponse.js';
import { completeReminderRequest } from './requestSchemas.js';
import { completedReminderResponseSchema } from './responseSchemas.js';

export type CompleteReminderControllerDependencies = {
  completeReminder: CompleteReminder;
  logger: AppLogger;
};

export class CompleteReminderController extends HttpController {
  private readonly completeReminder: CompleteReminder;
  private readonly logger: AppLogger;

  constructor({
    completeReminder,
    logger
  }: CompleteReminderControllerDependencies) {
    super();
    this.completeReminder = completeReminder;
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

      const completed = await this.completeReminder.execute(
        { ...body, id: params.id, userId: user.id },
        user.username,
        getExpectedVersions(res)
      );

      res.status(this.status()).json(
        checkResponse(
          completedReminderResponseSchema,
          toCompletedReminderResponse(completed),
          {
            resource: 'CompletedReminder',
            id: completed.reminder.id,
            logger: this.logger
          }
        )
      );
    } catch (error) {
      next(error);
    }
  };
}
