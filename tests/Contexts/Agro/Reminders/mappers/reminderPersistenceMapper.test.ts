import { Binary } from 'mongodb';

import { reminderPersistenceMapper } from '../../../../../src/Contexts/Agro/Reminders/mappers/reminderPersistenceMapper.js';
import { ReminderMother } from '../domain/mothers/ReminderMother.js';

describe('reminderPersistenceMapper', () => {
  it('should store every identifier as a UUID binary', () => {
    const reminder = ReminderMother.pendingForCrop();

    const document = reminderPersistenceMapper.toMongoDocument(reminder);

    expect(document._id).toBeInstanceOf(Binary);
    expect(document.userId).toBeInstanceOf(Binary);
    expect(document.bedId).toBeInstanceOf(Binary);
    expect(document.plantInstanceId).toBeInstanceOf(Binary);
  });

  it('should leave absent optional fields out of a bed reminder document', () => {
    const document = reminderPersistenceMapper.toMongoDocument(
      ReminderMother.pendingForBed()
    );

    expect(document).not.toHaveProperty('plantInstanceId');
    expect(document).not.toHaveProperty('resolvedAt');
    expect(document).not.toHaveProperty('dismissedReason');
    expect(document).not.toHaveProperty('notes');
  });

  it('should keep the due day as a calendar-day string and the resolution as a date', () => {
    const document = reminderPersistenceMapper.toMongoDocument(
      ReminderMother.completed()
    );

    expect(document.scheduledDate).toBe(ReminderMother.DEFAULT_DAY);
    expect(document.resolvedAt).toEqual(ReminderMother.RESOLVED_AT);
  });

  it.each([
    ['a bed reminder', () => ReminderMother.pendingForBed()],
    ['a crop reminder', () => ReminderMother.pendingForCrop()],
    ['a completed reminder', () => ReminderMother.completed()],
    [
      'a dismissed reminder with a reason',
      () => ReminderMother.dismissedWithReason('rain', { notes: 'kept' })
    ]
  ])('should round-trip %s', (_label, build) => {
    const reminder = build();

    const roundTripped = reminderPersistenceMapper.fromMongoDocument(
      reminderPersistenceMapper.toMongoDocument(reminder)
    );

    expect(roundTripped.toPrimitives()).toEqual(reminder.toPrimitives());
  });
});
