import {
  isCropDependent,
  REMINDER_TYPES,
  WORK_RECORDING_REMINDER_TYPES
} from '../../../../../../../src/Contexts/Agro/Reminders/domain/entities/types/ReminderType.js';

describe('ReminderType', () => {
  it('leaves without a log entry only the types completed by their status', () => {
    const recording: readonly string[] = WORK_RECORDING_REMINDER_TYPES;

    expect(recording).toHaveLength(9);
    expect(REMINDER_TYPES.filter((type) => !recording.includes(type))).toEqual([
      'rotation',
      'transplant',
      'thinning',
      'prickingOut',
      'sowing'
    ]);
  });

  describe('isCropDependent', () => {
    it.each([
      ['watering', false],
      ['pruning', true],
      ['treatment', true],
      ['harvest', true],
      ['fertilization', false],
      ['rotation', false],
      ['transplant', false],
      ['weeding', false],
      ['mulching', false],
      ['staking', true],
      ['soilPreparation', false],
      ['thinning', true],
      ['prickingOut', false],
      ['sowing', false]
    ] as const)(
      'evaluates whether %s needs a crop in the bed (%s)',
      (type, expected) => {
        const result = isCropDependent(type);

        expect(result).toBe(expected);
      }
    );
  });
});
