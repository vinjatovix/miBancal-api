import { makeInvoker } from 'awilix-express';

import type { CompleteReminderController } from '../../controllers/Reminders/CompleteReminderController.js';
import type { CorrectReminderCompletionController } from '../../controllers/Reminders/CorrectReminderCompletionController.js';
import type { CreateReminderController } from '../../controllers/Reminders/CreateReminderController.js';
import type { DeleteReminderController } from '../../controllers/Reminders/DeleteReminderController.js';
import type { GetReminderByIdController } from '../../controllers/Reminders/GetReminderByIdController.js';
import type { GetReminderCompletionController } from '../../controllers/Reminders/GetReminderCompletionController.js';
import type { ListRemindersController } from '../../controllers/Reminders/ListRemindersController.js';
import type { UndoReminderCompletionController } from '../../controllers/Reminders/UndoReminderCompletionController.js';
import type { UpdateReminderController } from '../../controllers/Reminders/UpdateReminderController.js';

const api = ({
  createReminderController,
  listRemindersController,
  getReminderByIdController,
  updateReminderController,
  completeReminderController,
  correctReminderCompletionController,
  getReminderCompletionController,
  undoReminderCompletionController,
  deleteReminderController
}: {
  createReminderController: CreateReminderController;
  listRemindersController: ListRemindersController;
  getReminderByIdController: GetReminderByIdController;
  updateReminderController: UpdateReminderController;
  completeReminderController: CompleteReminderController;
  correctReminderCompletionController: CorrectReminderCompletionController;
  getReminderCompletionController: GetReminderCompletionController;
  undoReminderCompletionController: UndoReminderCompletionController;
  deleteReminderController: DeleteReminderController;
}) => ({
  createReminder: createReminderController.run,
  listReminders: listRemindersController.run,
  getReminderById: getReminderByIdController.run,
  updateReminder: updateReminderController.run,
  completeReminder: completeReminderController.run,
  correctReminderCompletion: correctReminderCompletionController.run,
  getReminderCompletion: getReminderCompletionController.run,
  undoReminderCompletion: undoReminderCompletionController.run,
  deleteReminder: deleteReminderController.run
});

export const reminderApiInvoker = makeInvoker(api);
