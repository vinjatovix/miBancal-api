import { makeInvoker } from 'awilix-express';

import type {
  DeleteCultivationLogEntryController,
  GetCultivationLogEntryByIdController,
  ListCultivationLogEntriesController,
  PreviewEntryDeletionController,
  RecordCultivationLogEntryController
} from '../../controllers/CultivationLogEntries/index.js';

const api = ({
  recordCultivationLogEntryController,
  listCultivationLogEntriesController,
  getCultivationLogEntryByIdController,
  previewEntryDeletionController,
  deleteCultivationLogEntryController
}: {
  recordCultivationLogEntryController: RecordCultivationLogEntryController;
  listCultivationLogEntriesController: ListCultivationLogEntriesController;
  getCultivationLogEntryByIdController: GetCultivationLogEntryByIdController;
  previewEntryDeletionController: PreviewEntryDeletionController;
  deleteCultivationLogEntryController: DeleteCultivationLogEntryController;
}) => ({
  recordCultivationLogEntry: recordCultivationLogEntryController.run,
  listCultivationLogEntries: listCultivationLogEntriesController.run,
  getCultivationLogEntryById: getCultivationLogEntryByIdController.run,
  previewEntryDeletion: previewEntryDeletionController.run,
  deleteCultivationLogEntry: deleteCultivationLogEntryController.run
});

export const cultivationLogEntryApiInvoker = makeInvoker(api);
