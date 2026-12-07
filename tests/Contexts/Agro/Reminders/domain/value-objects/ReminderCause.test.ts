import { randomReminderId } from '../../../../../../src/Contexts/Agro/Reminders/domain/ReminderId.js';
import {
  OUTLOOK_ENTRIES,
  ReminderCause,
  type ReminderCausePrimitives
} from '../../../../../../src/Contexts/Agro/Reminders/domain/value-objects/ReminderCause.js';
import { invalidArgumentErrorsOf } from '../../../../../Contexts/shared/fixtures/invalidArgumentErrorsOf.js';

describe('ReminderCause', () => {
  it.each(OUTLOOK_ENTRIES.map((entry) => [entry]))(
    'should describe an anomaly risk raised by the %s outlook entry',
    (outlookEntry) => {
      const cause = ReminderCause.anomalyRisk(outlookEntry);

      expect(cause.kind).toBe('anomalyRisk');
      expect(cause.needsAnomalySlug).toBe(true);
      expect(cause.toPrimitives()).toEqual({
        kind: 'anomalyRisk',
        outlookEntry
      });
    }
  );

  it('should describe a follow-up of a previous reminder', () => {
    const previousReminderId = randomReminderId();
    const cause = ReminderCause.followUp(previousReminderId);

    expect(cause.kind).toBe('followUp');
    expect(cause.needsAnomalySlug).toBe(false);
    expect(cause.toPrimitives()).toEqual({
      kind: 'followUp',
      previousReminderId
    });
  });

  it.each<[string, ReminderCausePrimitives]>([
    ['an anomaly risk', { kind: 'anomalyRisk', outlookEntry: 'weatherRisk' }],
    [
      'a follow-up',
      { kind: 'followUp', previousReminderId: randomReminderId() }
    ]
  ])('should round-trip %s through its primitives', (_label, primitives) => {
    expect(ReminderCause.fromPrimitives(primitives).toPrimitives()).toEqual(
      primitives
    );
  });

  it('should reject an unknown kind', () => {
    const errors = invalidArgumentErrorsOf(() =>
      ReminderCause.fromPrimitives({
        kind: 'weather' as unknown as 'followUp',
        previousReminderId: randomReminderId()
      })
    );

    expect(errors).toHaveProperty(['cause.kind']);
  });

  it.each(['frost', 'favourableConditions'])(
    'should reject the outlook entry %s',
    (outlookEntry) => {
      const errors = invalidArgumentErrorsOf(() =>
        ReminderCause.fromPrimitives({
          kind: 'anomalyRisk',
          outlookEntry: outlookEntry as unknown as 'emergenceWindow'
        })
      );

      expect(errors).toHaveProperty(['cause.outlookEntry']);
    }
  );
});
