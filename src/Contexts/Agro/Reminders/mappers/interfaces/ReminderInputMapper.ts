import type { CreateReminderInput } from '../../application/useCases/interfaces/CreateReminderInput.js';
import type { UpdateReminderInput } from '../../application/useCases/interfaces/UpdateReminderInput.js';
import type { ReminderChanges } from '../../domain/entities/types/ReminderChanges.js';
import type { PlannedReminder } from '../../domain/entities/types/ReminderProps.js';
import type { CropView } from '../../domain/value-objects/ReminderTarget.js';

export interface ReminderInputMapper {
  toPlannedReminder(
    input: CreateReminderInput,
    crop: CropView | undefined
  ): PlannedReminder;
  toChanges(input: UpdateReminderInput): ReminderChanges;
}
