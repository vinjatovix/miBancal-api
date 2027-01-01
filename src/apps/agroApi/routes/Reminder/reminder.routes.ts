import type { Router } from 'express';

import {
  completeReminderRequest,
  createReminderRequest,
  deleteReminderRequest,
  getReminderByIdRequest,
  getReminderCompletionRequest,
  listRemindersRequest,
  undoReminderCompletionRequest,
  updateReminderRequest
} from '../../controllers/Reminders/requestSchemas.js';
import {
  auth,
  requireIfMatch,
  validateRequest
} from '../../middlewares/index.js';
import type { RegisterRoutes } from '../route.types.js';
import { API_PREFIXES } from '../shared/apiPrefixes.js';
import { reminderApiInvoker } from './reminderApiInvoker.js';

const prefix = API_PREFIXES.reminders;

export const registerRoutes: RegisterRoutes = (router: Router): void => {
  router.post(
    `${prefix}/`,
    auth,
    validateRequest(createReminderRequest),
    reminderApiInvoker('createReminder')
  );

  router.get(
    `${prefix}`,
    auth,
    validateRequest(listRemindersRequest),
    reminderApiInvoker('listReminders')
  );

  router.get(
    `${prefix}/:id`,
    auth,
    validateRequest(getReminderByIdRequest),
    reminderApiInvoker('getReminderById')
  );

  router.patch(
    `${prefix}/:id`,
    auth,
    requireIfMatch,
    validateRequest(updateReminderRequest),
    reminderApiInvoker('updateReminder')
  );

  router.get(
    `${prefix}/:id/completion`,
    auth,
    validateRequest(getReminderCompletionRequest),
    reminderApiInvoker('getReminderCompletion')
  );

  router.delete(
    `${prefix}/:id/completion`,
    auth,
    requireIfMatch,
    validateRequest(undoReminderCompletionRequest),
    reminderApiInvoker('undoReminderCompletion')
  );

  router.post(
    `${prefix}/:id/completion`,
    auth,
    requireIfMatch,
    validateRequest(completeReminderRequest),
    reminderApiInvoker('completeReminder')
  );

  router.put(
    `${prefix}/:id/completion`,
    auth,
    requireIfMatch,
    validateRequest(completeReminderRequest),
    reminderApiInvoker('correctReminderCompletion')
  );

  router.delete(
    `${prefix}/:id`,
    auth,
    requireIfMatch,
    validateRequest(deleteReminderRequest),
    reminderApiInvoker('deleteReminder')
  );
};
