import { type NextFunction, type Request, type Response } from 'express';

import type { UpdateReminder } from '../../../../Contexts/Agro/Reminders/application/useCases/UpdateReminder.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import {
  getExpectedVersions,
  setVersionETag
} from '../../shared/versionTags.js';
import { toReminderResponse } from './reminderResponse.js';
import { updateReminderRequest } from './requestSchemas.js';

export type UpdateReminderControllerDependencies = {
  updateReminder: UpdateReminder;
};

export class UpdateReminderController extends HttpController {
  protected readonly updateReminder: UpdateReminder;

  constructor({ updateReminder }: UpdateReminderControllerDependencies) {
    super();
    this.updateReminder = updateReminder;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params, body: dto } = getValidatedRequest(
        res,
        updateReminderRequest
      );
      const user = res.locals.user as UserSessionInfo;

      const reminder = await this.updateReminder.execute(
        { ...dto, id: params.id, userId: user.id },
        user.username,
        getExpectedVersions(res)
      );

      setVersionETag(res, reminder.version);
      res.status(this.status()).json(toReminderResponse(reminder));
    } catch (error) {
      next(error);
    }
  };
}
