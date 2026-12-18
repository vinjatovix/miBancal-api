import { boundedText } from '../../../../../shared/domain/utils/boundedText.js';

export const REMINDER_NOTES_MAX_LENGTH = 1000;

export class ReminderNotes {
  private constructor(readonly value: string) {}

  static create(value: string): ReminderNotes {
    return new ReminderNotes(
      boundedText(value, 'notes', REMINDER_NOTES_MAX_LENGTH)
    );
  }
}
