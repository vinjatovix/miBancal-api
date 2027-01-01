import type { CultivationLogEntry } from '../../../CultivationLogs/domain/entities/CultivationLogEntry.js';
import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import type { GardenAuthor } from '../../../shared/domain/GardenAuthor.js';
import type { ReminderRepository } from '../../domain/repositories/interfaces/ReminderRepository.js';
import { canChangeReminder, openReminder } from '../services/openReminder.js';
import type { RecordedCompletion } from '../services/RecordedCompletion.js';

export const COMPLETION_UNDO_STATES = [
  'undoable',
  'forbidden',
  'notRecorded'
] as const;

export type CompletionUndoState = (typeof COMPLETION_UNDO_STATES)[number];

export type ReminderCompletion = {
  readonly undo: CompletionUndoState;
  readonly entries: readonly CultivationLogEntry[];
};

export type GetReminderCompletionInput = GardenAuthor & {
  readonly id: string;
};

export type GetReminderCompletionDependencies = {
  reminderRepository: ReminderRepository;
  gardenAccess: GardenAccess;
  recordedCompletion: RecordedCompletion;
};

export class GetReminderCompletion {
  private readonly reminderRepository: ReminderRepository;
  private readonly gardenAccess: GardenAccess;
  private readonly recordedCompletion: RecordedCompletion;

  constructor({
    reminderRepository,
    gardenAccess,
    recordedCompletion
  }: GetReminderCompletionDependencies) {
    this.reminderRepository = reminderRepository;
    this.gardenAccess = gardenAccess;
    this.recordedCompletion = recordedCompletion;
  }

  async execute({
    id,
    userId,
    username
  }: GetReminderCompletionInput): Promise<ReminderCompletion> {
    const reminder = await openReminder(
      {
        reminderRepository: this.reminderRepository,
        gardenAccess: this.gardenAccess
      },
      id,
      userId
    );
    if (!reminder.hasRecordedWork()) {
      return { undo: 'notRecorded', entries: [] };
    }

    const entries = await this.recordedCompletion.entriesOf(reminder);
    const canUndo =
      (await canChangeReminder(reminder, userId, this.gardenAccess)) &&
      (await this.recordedCompletion.canDeleteAll(entries, {
        userId,
        username
      }));

    return canUndo
      ? { undo: 'undoable', entries }
      : { undo: 'forbidden', entries: [] };
  }
}
