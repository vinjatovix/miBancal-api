import { type NextFunction, type Request, type Response } from 'express';
import httpStatus from 'http-status';

import type { CreateReminder } from '../../../../Contexts/Agro/Reminders/application/useCases/CreateReminder.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import { setVersionETag } from '../../shared/versionTags.js';
import { toReminderResponse } from './reminderResponse.js';
import { createReminderRequest } from './requestSchemas.js';

export type CreateReminderControllerDependencies = {
  createReminder: CreateReminder;
};

export class CreateReminderController extends HttpController {
  protected readonly createReminder: CreateReminder;

  constructor({ createReminder }: CreateReminderControllerDependencies) {
    super();
    this.createReminder = createReminder;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { body: dto } = getValidatedRequest(res, createReminderRequest);
      const user = res.locals.user as UserSessionInfo;

      const reminder = await this.createReminder.execute(
        { ...dto, userId: user.id },
        user.username
      );

      setVersionETag(res, reminder.version);
      res.status(httpStatus.CREATED).json(toReminderResponse(reminder));
    } catch (error) {
      next(error);
    }
  };
}
