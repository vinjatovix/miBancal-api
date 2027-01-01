import type { MetadataPrimitives } from '../../../../../shared/domain/MetadataPrimitives.js';
import type { ReminderCausePrimitives } from '../../value-objects/ReminderCause.js';
import type { ReminderDeferralPrimitives } from '../../value-objects/ReminderDeferral.js';
import type { ReminderOrigin } from './ReminderOrigin.js';
import type { ReminderScope } from './ReminderScope.js';
import type { ReminderStatus } from './ReminderStatus.js';
import type { ReminderType } from './ReminderType.js';
import type { ResolutionCode } from './ResolutionCode.js';

export type ReminderPrimitives = {
  id: string;
  userId: string;
  scope: ReminderScope;
  bedId: string;
  plantInstanceIds?: string[];
  type: ReminderType;
  scheduledDate: string;
  status: ReminderStatus;
  resolvedAt?: Date;
  dismissedReason?: string;
  notes?: string;
  /** Someone other than the creator wrote the current notes. */
  notesByOther?: true;
  origin: ReminderOrigin;
  anomalySlug?: string;
  cause?: ReminderCausePrimitives;
  deferral?: ReminderDeferralPrimitives;
  resolutionCode?: ResolutionCode;
  /** The log entries written by its completion. */
  recordedEntryIds?: string[];
  metadata: MetadataPrimitives;
  version: number;
};
