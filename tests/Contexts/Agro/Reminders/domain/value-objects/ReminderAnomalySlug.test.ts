import { ReminderAnomalySlug } from '../../../../../../src/Contexts/Agro/Reminders/domain/value-objects/ReminderAnomalySlug.js';
import { invalidArgumentErrorsOf } from '../../../../../Contexts/shared/fixtures/invalidArgumentErrorsOf.js';

describe('ReminderAnomalySlug', () => {
  it('should keep the trimmed slug', () => {
    expect(ReminderAnomalySlug.create('  powdery-mildew ').value).toBe(
      'powdery-mildew'
    );
  });

  it.each([['a'], ['aphid'], ['tomato-leaf-curl-2'], ['a'.repeat(120)]])(
    'should accept the kebab-case slug %s',
    (value) => {
      expect(ReminderAnomalySlug.create(value).value).toBe(value);
    }
  );

  it.each([
    [''],
    ['   '],
    ['a'.repeat(121)],
    ['Powdery-mildew'],
    ['powdery mildew'],
    ['-aphid'],
    ['aphid-'],
    ['powdery--mildew']
  ])('should reject %j on the anomaly slug field', (value) => {
    const errors = invalidArgumentErrorsOf(() =>
      ReminderAnomalySlug.create(value)
    );

    expect(errors).toHaveProperty('anomalySlug');
  });
});
