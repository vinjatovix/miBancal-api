import { CalendarDate } from '../../../../shared/domain/value-objects/CalendarDate.js';
import { createUserId } from '../../../Auth/domain/UserId.js';
import { InvalidArgumentException } from '../../../shared/domain/errors/index.js';
import { createBedId } from '../../Beds/domain/BedId.js';
import type { CreateReminderInput } from '../application/useCases/interfaces/CreateReminderInput.js';
import type { UpdateReminderInput } from '../application/useCases/interfaces/UpdateReminderInput.js';
import type { ReminderChanges } from '../domain/entities/types/ReminderChanges.js';
import type { PlannedReminder } from '../domain/entities/types/ReminderProps.js';
import { createReminderId } from '../domain/ReminderId.js';
import { DismissalReason } from '../domain/value-objects/DismissalReason.js';
import { ReminderAnomalySlug } from '../domain/value-objects/ReminderAnomalySlug.js';
import { ReminderNotes } from '../domain/value-objects/ReminderNotes.js';
import {
  type CropView,
  ReminderTarget
} from '../domain/value-objects/ReminderTarget.js';
import type { ReminderInputMapper } from './interfaces/ReminderInputMapper.js';

const dueDay = (value: string): CalendarDate =>
  CalendarDate.parse(value, 'scheduledDate');

const nullableReason = (value: string | null): DismissalReason | null =>
  value === null ? null : DismissalReason.create(value);

const nullableNotes = (value: string | null): ReminderNotes | null =>
  value === null ? null : ReminderNotes.create(value);

const targetOf = (
  input: CreateReminderInput,
  crop: CropView | undefined
): ReminderTarget => {
  const bedId = createBedId(input.bedId);

  if (input.scope === 'bed') return ReminderTarget.bed(bedId);

  if (crop === undefined) {
    throw new InvalidArgumentException(
      'plantInstanceId is required when the scope is instance',
      { plantInstanceId: 'is required when the scope is instance' }
    );
  }

  return ReminderTarget.crop(bedId, crop);
};

export const reminderInputMapper: ReminderInputMapper = {
  toPlannedReminder(
    input: CreateReminderInput,
    crop: CropView | undefined
  ): PlannedReminder {
    return {
      id: createReminderId(input.id),
      userId: createUserId(input.userId),
      target: targetOf(input, crop),
      type: input.type,
      scheduledDate: dueDay(input.scheduledDate),
      ...(input.notes !== undefined && {
        notes: ReminderNotes.create(input.notes)
      }),
      ...(input.anomalySlug !== undefined && {
        anomalySlug: ReminderAnomalySlug.create(input.anomalySlug)
      })
    };
  },

  toChanges(input: UpdateReminderInput): ReminderChanges {
    return {
      ...(input.status !== undefined && { status: input.status }),
      ...(input.dismissedReason !== undefined && {
        dismissedReason: nullableReason(input.dismissedReason)
      }),
      ...(input.scheduledDate !== undefined && {
        scheduledDate: dueDay(input.scheduledDate)
      }),
      ...(input.type !== undefined && { type: input.type }),
      ...(input.notes !== undefined && {
        notes: nullableNotes(input.notes)
      })
    };
  }
};
