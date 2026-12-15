import { ReminderNotes } from '../../../../../../src/Contexts/Agro/Reminders/domain/value-objects/ReminderNotes.js';
import { invalidArgumentErrorsOf } from '../../../../../Contexts/shared/fixtures/invalidArgumentErrorsOf.js';

describe('ReminderNotes', () => {
  it('should keep the trimmed text', () => {
    const notes = ReminderNotes.create('  water at dawn  ');

    expect(notes.value).toBe('water at dawn');
  });

  it('should accept exactly 1000 characters', () => {
    const notes = ReminderNotes.create('a'.repeat(1000));

    expect(notes.value).toHaveLength(1000);
  });

  it.each([[''], ['   '], ['\t\n']])(
    'should reject the blank text %j on the notes field',
    (value) => {
      const errors = invalidArgumentErrorsOf(() => ReminderNotes.create(value));

      expect(errors).toHaveProperty('notes');
    }
  );

  it('should reject more than 1000 characters on the notes field', () => {
    const errors = invalidArgumentErrorsOf(() =>
      ReminderNotes.create('a'.repeat(1001))
    );

    expect(errors).toHaveProperty('notes');
  });
});
