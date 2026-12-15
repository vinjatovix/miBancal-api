import { DeleteReminder } from '../../../../../../src/Contexts/Agro/Reminders/application/useCases/DeleteReminder.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import {
  DomainNotFoundException,
  DomainStaleVersionException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { ReminderRepositoryMock } from '../../__mocks__/ReminderRepositoryMock.js';
import { ReminderMother } from '../../domain/mothers/ReminderMother.js';

describe('DeleteReminder', () => {
  let reminders: ReminderRepositoryMock;
  let useCase: DeleteReminder;

  beforeEach(() => {
    reminders = new ReminderRepositoryMock();
    useCase = new DeleteReminder({ reminderRepository: reminders });
  });

  it.each([
    ['pending', () => ReminderMother.pendingForBed({ version: 2 })],
    ['completed', () => ReminderMother.completed({ version: 2 })],
    [
      'dismissed',
      () => ReminderMother.dismissedWithReason('rain', { version: 2 })
    ]
  ])(
    'should delete a %s reminder at its current version',
    async (_state, build) => {
      const reminder = build();
      reminders.addToStorage(reminder);

      await useCase.execute(reminder.id, reminder.userId, [2]);

      reminders.assertDeleteHasBeenCalledWith(reminder.id, 2);
      expect(reminders.getStored(reminder.id)).toBeUndefined();
    }
  );

  it("should answer not found for another user's reminder", async () => {
    const reminder = ReminderMother.pendingForBed();
    reminders.addToStorage(reminder);

    const remove = useCase.execute(reminder.id, randomUserId(), [0]);

    await expect(remove).rejects.toBeInstanceOf(DomainNotFoundException);
    reminders.assertDeleteNotCalled();
  });

  it('should reject a stale version without deleting', async () => {
    const reminder = ReminderMother.pendingForBed({ version: 2 });
    reminders.addToStorage(reminder);

    const remove = useCase.execute(reminder.id, reminder.userId, [1]);

    await expect(remove).rejects.toBeInstanceOf(DomainStaleVersionException);
    reminders.assertDeleteNotCalled();
  });

  it('should answer stale when the guarded delete removes nothing', async () => {
    const reminder = ReminderMother.pendingForBed();
    reminders.addToStorage(reminder);
    reminders.simulateConcurrentDelete();

    const remove = useCase.execute(reminder.id, reminder.userId, [0]);

    await expect(remove).rejects.toBeInstanceOf(DomainStaleVersionException);
  });
});
