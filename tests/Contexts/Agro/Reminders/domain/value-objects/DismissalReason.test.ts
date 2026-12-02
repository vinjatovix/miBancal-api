import { DismissalReason } from '../../../../../../src/Contexts/Agro/Reminders/domain/value-objects/DismissalReason.js';
import { invalidArgumentErrorsOf } from '../../../../../Contexts/shared/fixtures/invalidArgumentErrorsOf.js';

describe('DismissalReason', () => {
  it('should keep the trimmed text', () => {
    const reason = DismissalReason.create('  it rained  ');

    expect(reason.value).toBe('it rained');
  });

  it('should accept exactly 200 characters', () => {
    const reason = DismissalReason.create('a'.repeat(200));

    expect(reason.value).toHaveLength(200);
  });

  it.each([[''], ['   '], ['\t\n']])(
    'should reject the blank text %j on the dismissedReason field',
    (value) => {
      const errors = invalidArgumentErrorsOf(() =>
        DismissalReason.create(value)
      );

      expect(errors).toHaveProperty('dismissedReason');
    }
  );

  it('should reject more than 200 characters on the dismissedReason field', () => {
    const errors = invalidArgumentErrorsOf(() =>
      DismissalReason.create('a'.repeat(201))
    );

    expect(errors).toHaveProperty('dismissedReason');
  });
});
