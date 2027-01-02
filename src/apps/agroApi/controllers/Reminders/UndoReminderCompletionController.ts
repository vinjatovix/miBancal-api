import { type NextFunction, type Request, type Response } from 'express';

import type { UndoReminderCompletion } from '../../../../Contexts/Agro/Reminders/application/useCases/UndoReminderCompletion.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import {
  getExpectedVersions,
  setVersionETag
} from '../../shared/versionTags.js';
import { toReminderResponse } from './reminderResponse.js';
import { undoReminderCompletionRequest } from './requestSchemas.js';

export type UndoReminderCompletionControllerDependencies = {
  undoReminderCompletion: UndoReminderCompletion;
};

export class UndoReminderCompletionController extends HttpController {
  private readonly undoReminderCompletion: UndoReminderCompletion;

  constructor({
    undoReminderCompletion
  }: UndoReminderCompletionControllerDependencies) {
    super();
    this.undoReminderCompletion = undoReminderCompletion;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params } = getValidatedRequest(
        res,
        undoReminderCompletionRequest
      );
      const user = res.locals.user as UserSessionInfo;

      const reminder = await this.undoReminderCompletion.execute(
        { id: params.id, userId: user.id, username: user.username },
        getExpectedVersions(res)
      );

      setVersionETag(res, reminder.version);
      res.status(this.status()).json(toReminderResponse(reminder));
    } catch (error) {
      next(error);
    }
  };
}
