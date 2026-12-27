import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import { openReminder } from '../../../../../../src/Contexts/Agro/Reminders/application/services/openReminder.js';
import type { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import { randomReminderId } from '../../../../../../src/Contexts/Agro/Reminders/domain/ReminderId.js';
import type { UserSessionInfo } from '../../../../../../src/Contexts/Auth/application/index.js';
import { DomainNotFoundException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { SharedGarden } from '../../../LocationSharing/fixtures/SharedGarden.js';
import { ReminderRepositoryMock } from '../../__mocks__/ReminderRepositoryMock.js';
import { ReminderMother } from '../../domain/mothers/ReminderMother.js';

describe('openReminder', () => {
  let garden: SharedGarden;
  let reminders: ReminderRepositoryMock;

  beforeEach(() => {
    garden = new SharedGarden();
    reminders = new ReminderRepositoryMock();
  });

  const reminderOf = (bed: Bed, userId: string = garden.owner.id): Reminder => {
    const reminder = ReminderMother.pendingForBed({ userId, bedId: bed.id });
    reminders.addToStorage(reminder);

    return reminder;
  };

  const openAs = ({ id: userId }: UserSessionInfo, id: string) =>
    openReminder(
      { reminderRepository: reminders, gardenAccess: garden.gardenAccess },
      id,
      userId
    );

  const expectHidden = async (
    person: UserSessionInfo,
    { id, target }: Reminder
  ): Promise<void> => {
    const open = openAs(person, id);

    await expect(open).rejects.toBeInstanceOf(DomainNotFoundException);
    await expect(open).rejects.toHaveProperty(
      'message',
      expect.stringContaining(id)
    );
    await expect(open).rejects.not.toHaveProperty(
      'message',
      expect.stringContaining(target.bedId)
    );
  };

  it('opens the reminder of a shared bed to the owner and to the editor', async () => {
    const reminder = reminderOf(garden.addBed(garden.shared));

    for (const person of [garden.owner, garden.editor]) {
      expect((await openAs(person, reminder.id)).id).toBe(reminder.id);
    }
  });

  it('keeps the reminder of a deleted bed for the owner only, and does not name the bed', async () => {
    const reminder = reminderOf(garden.addDeletedBed(garden.shared));

    expect((await openAs(garden.owner, reminder.id)).id).toBe(reminder.id);
    await expectHidden(garden.editor, reminder);
  });

  it('hides from an editor the reminder of a bed of an unshared location', async () => {
    await expectHidden(
      garden.editor,
      reminderOf(garden.addBed(garden.unshared))
    );
  });

  it('hides it from a stranger and from a former editor', async () => {
    const reminder = reminderOf(garden.addBed(garden.shared));
    await garden.endAccess();

    await expectHidden(garden.stranger, reminder);
    await expectHidden(garden.editor, reminder);
  });

  it('hides a reminder whose owner is not that of the bed', async () => {
    const reminder = reminderOf(
      garden.addBed(garden.shared),
      garden.stranger.id
    );

    await expectHidden(garden.editor, reminder);
  });

  it('does not find an unknown reminder', async () => {
    await expect(
      openAs(garden.owner, randomReminderId())
    ).rejects.toBeInstanceOf(DomainNotFoundException);
  });
});
