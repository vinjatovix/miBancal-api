import type { UncheckedDetails } from '../../../../CultivationLogs/domain/entities/types/CultivationLogDetails.js';
import type { WorkRecordingReminderType } from '../../../domain/entities/types/ReminderType.js';

export type SpeciesHarvest = {
  plantId: string;
  yieldGrams?: number | undefined;
};

export type HarvestDone = {
  type: 'harvest';
  harvests: readonly SpeciesHarvest[];
};

export type OtherWorkDone = {
  type: Exclude<WorkRecordingReminderType, 'harvest'>;
  details?: UncheckedDetails | undefined;
};

export type WorkDone = {
  date: string;
  notes?: string | undefined;
} & (HarvestDone | OtherWorkDone);

export type CompleteReminderInput = WorkDone & {
  id: string;
  userId: string;
};
