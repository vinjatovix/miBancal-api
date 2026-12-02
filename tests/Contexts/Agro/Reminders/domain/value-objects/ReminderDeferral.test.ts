import { ReminderDeferral } from '../../../../../../src/Contexts/Agro/Reminders/domain/value-objects/ReminderDeferral.js';
import { CalendarDate } from '../../../../../../src/shared/domain/value-objects/CalendarDate.js';
import { invalidArgumentErrorsOf } from '../../../../../Contexts/shared/fixtures/invalidArgumentErrorsOf.js';

const day = (value: string): CalendarDate =>
  CalendarDate.parse(value, 'scheduledDate');

describe('ReminderDeferral', () => {
  it('should keep the due day as the original day on the first move', () => {
    const deferral = ReminderDeferral.first(day('2026-12-05'), 'rain');

    expect(deferral.toPrimitives()).toEqual({
      originalDate: '2026-12-05',
      reason: 'rain'
    });
  });

  it('should keep the original day on a later move', () => {
    const moved = ReminderDeferral.first(day('2026-12-05'), 'rain').movedFor(
      'rain'
    );

    expect(moved.originalDate.toString()).toBe('2026-12-05');
    expect(moved.reason).toBe('rain');
  });

  it('should round-trip through its primitives', () => {
    const primitives = { originalDate: '2026-12-05', reason: 'rain' } as const;

    expect(ReminderDeferral.fromPrimitives(primitives).toPrimitives()).toEqual(
      primitives
    );
  });

  it('should reject an unknown reason', () => {
    const errors = invalidArgumentErrorsOf(() =>
      ReminderDeferral.fromPrimitives({
        originalDate: '2026-12-05',
        reason: 'frost' as unknown as 'rain'
      })
    );

    expect(errors).toHaveProperty(['deferral.reason']);
  });

  it('should reject an original day that is not a calendar day', () => {
    const errors = invalidArgumentErrorsOf(() =>
      ReminderDeferral.fromPrimitives({
        originalDate: '2026-02-30',
        reason: 'rain'
      })
    );

    expect(errors).toHaveProperty(['deferral.originalDate']);
  });
});
