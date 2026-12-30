import { isCropDependent } from '../../../../../../../src/Contexts/Agro/Reminders/domain/entities/types/ReminderType.js';

describe('ReminderType', () => {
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
