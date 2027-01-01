import { UntouchedFollowUps } from '../../../../../../src/Contexts/Agro/Reminders/application/services/UntouchedFollowUps.js';
import type { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import { randomReminderId } from '../../../../../../src/Contexts/Agro/Reminders/domain/ReminderId.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { DomainConcurrentModificationException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { CalendarDate } from '../../../../../../src/shared/domain/value-objects/CalendarDate.js';
import { ReminderRepositoryMock } from '../../__mocks__/ReminderRepositoryMock.js';
import { ReminderMother } from '../../domain/mothers/ReminderMother.js';

describe('UntouchedFollowUps', () => {
  const ownerId = randomUserId();
  const previousId = randomReminderId();
  let reminders: ReminderRepositoryMock;
  let followUps: UntouchedFollowUps;

  beforeEach(() => {
    reminders = new ReminderRepositoryMock();
    followUps = new UntouchedFollowUps({ reminderRepository: reminders });
  });

  const planned = (previous: string = previousId): Reminder => {
    const reminder = ReminderMother.systemFollowUp(previous, {
      userId: ownerId
    });
    reminders.addToStorage(reminder);

    return reminder;
  };

  it('deletes every one that nobody touched and answers them', async () => {
    const untouched = [planned(), planned()];
    const ofAnother = planned(randomReminderId());

    expect(await followUps.deleteAfter(ownerId, [previousId])).toEqual(
      untouched
    );
    expect(await reminders.findAllOwnedBy(ownerId)).toEqual([ofAnother]);
  });

  it('keeps one that a person moved to another day', async () => {
    const moved = planned();
    moved.reschedule(
      CalendarDate.parse('2026-12-20', 'scheduledDate'),
      ReminderMother.ACTOR,
      ReminderMother.SYSTEM_AT
    );

    expect(await followUps.deleteAfter(ownerId, [previousId])).toEqual([]);
    expect(reminders.getStored(moved.id)).toBe(moved);
    reminders.assertDeleteNotCalled();
  });

  it('fails when one changed meanwhile', async () => {
    const { id, version } = planned();
    reminders.simulateConcurrentDelete();

    await expect(
      followUps.deleteAfter(ownerId, [previousId])
    ).rejects.toBeInstanceOf(DomainConcurrentModificationException);
    reminders.assertDeleteHasBeenCalledWith(id, version);
  });
});
