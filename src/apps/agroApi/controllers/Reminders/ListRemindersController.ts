import { type NextFunction, type Request, type Response } from 'express';

import type { ListUserReminders } from '../../../../Contexts/Agro/Reminders/application/useCases/ListUserReminders.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import { splitPermission } from '../../shared/permissionFilter.js';
import { toListedReminderResponse } from './reminderResponse.js';
import { listRemindersRequest } from './requestSchemas.js';

export type ListRemindersControllerDependencies = {
  listUserReminders: ListUserReminders;
};

export class ListRemindersController extends HttpController {
  protected readonly listUserReminders: ListUserReminders;

  constructor({ listUserReminders }: ListRemindersControllerDependencies) {
    super();
    this.listUserReminders = listUserReminders;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { query } = getValidatedRequest(res, listRemindersRequest);
      const user = res.locals.user as UserSessionInfo;

      const page = await this.listUserReminders.execute(user.id, {
        ...splitPermission(query.filter),
        ...(query.sort && { sort: query.sort }),
        pagination: query.pagination
      });

      res.status(this.status()).json({
        data: page.data.map(toListedReminderResponse),
        pagination: page.pagination
      });
    } catch (error) {
      next(error);
    }
  };
}
