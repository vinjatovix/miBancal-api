import type { NextFunction, Request, Response } from 'express';
import httpStatus from 'http-status';

import type { DeleteReminder } from '../../../../Contexts/Agro/Reminders/application/useCases/DeleteReminder.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import { getExpectedVersions } from '../../shared/versionTags.js';
import { deleteReminderRequest } from './requestSchemas.js';

export type DeleteReminderControllerDependencies = {
  deleteReminder: DeleteReminder;
};

export class DeleteReminderController extends HttpController {
  private readonly deleteReminder: DeleteReminder;

  constructor({ deleteReminder }: DeleteReminderControllerDependencies) {
    super();
    this.deleteReminder = deleteReminder;
  }

  protected override status(): number {
    return httpStatus.NO_CONTENT;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params } = getValidatedRequest(res, deleteReminderRequest);
      const user = res.locals.user as UserSessionInfo;

      await this.deleteReminder.execute(
        { id: params.id, userId: user.id, username: user.username },
        getExpectedVersions(res)
      );

      res.status(this.status()).end();
    } catch (error) {
      next(error);
    }
  };
}
