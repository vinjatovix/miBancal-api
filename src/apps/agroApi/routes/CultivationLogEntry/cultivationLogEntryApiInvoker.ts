import { makeInvoker } from 'awilix-express';

import type {
  DeleteCultivationLogEntryController,
  GetCultivationLogEntryByIdController,
  ListCultivationLogEntriesController,
  RecordCultivationLogEntryController
} from '../../controllers/CultivationLogEntries/index.js';

const api = ({
  recordCultivationLogEntryController,
  listCultivationLogEntriesController,
  getCultivationLogEntryByIdController,
  deleteCultivationLogEntryController
}: {
  recordCultivationLogEntryController: RecordCultivationLogEntryController;
  listCultivationLogEntriesController: ListCultivationLogEntriesController;
  getCultivationLogEntryByIdController: GetCultivationLogEntryByIdController;
  deleteCultivationLogEntryController: DeleteCultivationLogEntryController;
}) => ({
  recordCultivationLogEntry: recordCultivationLogEntryController.run,
  listCultivationLogEntries: listCultivationLogEntriesController.run,
  getCultivationLogEntryById: getCultivationLogEntryByIdController.run,
  deleteCultivationLogEntry: deleteCultivationLogEntryController.run
});

export const cultivationLogEntryApiInvoker = makeInvoker(api);
