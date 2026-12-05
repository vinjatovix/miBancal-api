import { reminderDomainMapper } from '../../../../../src/Contexts/Agro/Reminders/mappers/reminderDomainMapper.js';
import { ReminderMother } from '../domain/mothers/ReminderMother.js';

describe('reminderDomainMapper', () => {
  it.each([
    ['a pending bed reminder', ReminderMother.bedPrimitives()],
    ['a pending crop reminder', ReminderMother.cropPrimitives()],
    [
      'a completed reminder',
      ReminderMother.bedPrimitives({
        status: 'completed',
        resolvedAt: ReminderMother.RESOLVED_AT
      })
    ],
    [
      'a dismissed reminder with reason and notes',
      ReminderMother.cropPrimitives({
        status: 'dismissed',
        resolvedAt: ReminderMother.RESOLVED_AT,
        dismissedReason: 'rain',
        notes: 'north side'
      })
    ]
  ])('should round-trip %s', (_label, primitives) => {
    const reminder = reminderDomainMapper.fromPrimitives(primitives);

    expect(reminderDomainMapper.toPrimitives(reminder)).toEqual(primitives);
  });

  it('should leave absent optional keys out', () => {
    const primitives = reminderDomainMapper.toPrimitives(
      ReminderMother.pendingForBed()
    );

    expect(primitives).not.toHaveProperty('plantInstanceId');
    expect(primitives).not.toHaveProperty('resolvedAt');
    expect(primitives).not.toHaveProperty('dismissedReason');
    expect(primitives).not.toHaveProperty('notes');
  });
});
