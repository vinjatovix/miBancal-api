import type { CalendarDate } from '../../../../../../shared/domain/value-objects/CalendarDate.js';
import type { UserId } from '../../../../../Auth/domain/UserId.js';
import type { Metadata } from '../../../../../shared/domain/valueObject/Metadata.js';
import type { CultivationLogEntryId } from '../../../../CultivationLogs/domain/CultivationLogEntryId.js';
import type { LoggedEntryKey } from '../../LoggedAction.js';
import type { ReminderId } from '../../ReminderId.js';
import type { DismissalReason } from '../../value-objects/DismissalReason.js';
import type { ReminderAnomalySlug } from '../../value-objects/ReminderAnomalySlug.js';
import type { ReminderCause } from '../../value-objects/ReminderCause.js';
import type { ReminderDeferral } from '../../value-objects/ReminderDeferral.js';
import type { ReminderNotes } from '../../value-objects/ReminderNotes.js';
import type { ReminderProvenance } from '../../value-objects/ReminderProvenance.js';
import type { ReminderTarget } from '../../value-objects/ReminderTarget.js';
import type { ReminderStatus } from './ReminderStatus.js';
import type { ReminderType } from './ReminderType.js';
import type { ResolutionCode } from './ResolutionCode.js';

export type ReminderProps = {
  id: ReminderId;
  userId: UserId;
  target: ReminderTarget;
  type: ReminderType;
  scheduledDate: CalendarDate;
  status: ReminderStatus;
  resolvedAt?: Date | undefined;
  dismissedReason?: DismissalReason | undefined;
  notes?: ReminderNotes | undefined;
  notesByOther?: true | undefined;
  provenance: ReminderProvenance;
  deferral?: ReminderDeferral | undefined;
  resolutionCode?: ResolutionCode | undefined;
  recordedEntryIds?: readonly CultivationLogEntryId[] | undefined;
  resolvedByEntry?: LoggedEntryKey | undefined;
  changedByPerson?: true | undefined;
  metadata: Metadata;
  version: number;
};

export type PlannedReminder = {
  id: ReminderId;
  userId: UserId;
  target: ReminderTarget;
  type: ReminderType;
  scheduledDate: CalendarDate;
  notes?: ReminderNotes | undefined;
  anomalySlug?: ReminderAnomalySlug | undefined;
};

export type SystemPlannedReminder = PlannedReminder & { cause: ReminderCause };
