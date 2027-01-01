import { makeInvoker } from 'awilix-express';

import type { CompleteReminderController } from '../../controllers/Reminders/CompleteReminderController.js';
import type { CreateReminderController } from '../../controllers/Reminders/CreateReminderController.js';
import type { DeleteReminderController } from '../../controllers/Reminders/DeleteReminderController.js';
import type { GetReminderByIdController } from '../../controllers/Reminders/GetReminderByIdController.js';
import type { ListRemindersController } from '../../controllers/Reminders/ListRemindersController.js';
import type { UpdateReminderController } from '../../controllers/Reminders/UpdateReminderController.js';

const api = ({
  createReminderController,
  listRemindersController,
  getReminderByIdController,
  updateReminderController,
  completeReminderController,
  deleteReminderController
}: {
  createReminderController: CreateReminderController;
  listRemindersController: ListRemindersController;
  getReminderByIdController: GetReminderByIdController;
  updateReminderController: UpdateReminderController;
  completeReminderController: CompleteReminderController;
  deleteReminderController: DeleteReminderController;
}) => ({
  createReminder: createReminderController.run,
  listReminders: listRemindersController.run,
  getReminderById: getReminderByIdController.run,
  updateReminder: updateReminderController.run,
  completeReminder: completeReminderController.run,
  deleteReminder: deleteReminderController.run
});

export const reminderApiInvoker = makeInvoker(api);
