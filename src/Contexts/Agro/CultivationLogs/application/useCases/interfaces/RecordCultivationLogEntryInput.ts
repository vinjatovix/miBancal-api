import type { ReportedWorkInput } from '../../../domain/value-objects/ReportedWork.js';

export type RecordCultivationLogEntryInput = ReportedWorkInput & {
  id: string;
  userId: string;
  recordedBy: string;
};
