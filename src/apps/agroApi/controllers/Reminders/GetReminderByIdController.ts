import { type NextFunction, type Request, type Response } from 'express';

import type { GetReminderById } from '../../../../Contexts/Agro/Reminders/application/useCases/GetReminderById.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import { setVersionETag } from '../../shared/versionTags.js';
import { toReminderResponse } from './reminderResponse.js';
import { getReminderByIdRequest } from './requestSchemas.js';

export type GetReminderByIdControllerDependencies = {
  getReminderById: GetReminderById;
};

export class GetReminderByIdController extends HttpController {
  protected readonly getReminderById: GetReminderById;

  constructor({ getReminderById }: GetReminderByIdControllerDependencies) {
    super();
    this.getReminderById = getReminderById;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params } = getValidatedRequest(res, getReminderByIdRequest);
      const user = res.locals.user as UserSessionInfo;

      const reminder = await this.getReminderById.execute(params.id, user.id);

      setVersionETag(res, reminder.version);
      res.status(this.status()).json(toReminderResponse(reminder));
    } catch (error) {
      next(error);
    }
  };
}
