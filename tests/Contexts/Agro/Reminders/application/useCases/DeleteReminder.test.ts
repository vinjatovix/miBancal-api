import { DeleteReminder } from '../../../../../../src/Contexts/Agro/Reminders/application/useCases/DeleteReminder.js';
import type { DeleteReminderInput } from '../../../../../../src/Contexts/Agro/Reminders/application/useCases/interfaces/DeleteReminderInput.js';
import type { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import { SYSTEM_ACTOR } from '../../../../../../src/Contexts/Agro/Reminders/domain/systemActor.js';
import type { UserSessionInfo } from '../../../../../../src/Contexts/Auth/application/index.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import {
  DomainForbiddenException,
  DomainNotFoundException,
  DomainStaleVersionException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { SharedGarden } from '../../../LocationSharing/fixtures/SharedGarden.js';
import { ReminderRepositoryMock } from '../../__mocks__/ReminderRepositoryMock.js';
import { ReminderMother } from '../../domain/mothers/ReminderMother.js';

describe('DeleteReminder', () => {
  let reminders: ReminderRepositoryMock;
  let garden: SharedGarden;
  let useCase: DeleteReminder;

  const asOwner = ({ id, userId }: Reminder): DeleteReminderInput => ({
    id,
    userId,
    username: 'garden-owner'
  });

  beforeEach(() => {
    garden = new SharedGarden();
    reminders = new ReminderRepositoryMock();
    useCase = new DeleteReminder({
      reminderRepository: reminders,
      gardenAccess: garden.gardenAccess
    });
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

      await useCase.execute(asOwner(reminder), [2]);

      reminders.assertDeleteHasBeenCalledWith(reminder.id, 2);
      expect(reminders.getStored(reminder.id)).toBeUndefined();
    }
  );

  it("should answer not found for another user's reminder", async () => {
    const reminder = ReminderMother.pendingForBed();
    reminders.addToStorage(reminder);

    const remove = useCase.execute(
      { ...asOwner(reminder), userId: randomUserId() },
      [0]
    );

    await expect(remove).rejects.toBeInstanceOf(DomainNotFoundException);
    reminders.assertDeleteNotCalled();
  });

  it('should reject a stale version without deleting', async () => {
    const reminder = ReminderMother.pendingForBed({ version: 2 });
    reminders.addToStorage(reminder);

    const remove = useCase.execute(asOwner(reminder), [1]);

    await expect(remove).rejects.toBeInstanceOf(DomainStaleVersionException);
    reminders.assertDeleteNotCalled();
  });

  it('should answer stale when the guarded delete removes nothing', async () => {
    const reminder = ReminderMother.pendingForBed();
    reminders.addToStorage(reminder);
    reminders.simulateConcurrentDelete();

    const remove = useCase.execute(asOwner(reminder), [0]);

    await expect(remove).rejects.toBeInstanceOf(DomainStaleVersionException);
  });

  describe('in a shared garden', () => {
    const plannedBy = (createdBy: string): Reminder => {
      const reminder = ReminderMother.writtenBy(
        { createdBy, updatedBy: createdBy },
        ReminderMother.bedPrimitives({
          userId: garden.owner.id,
          bedId: garden.addBed(garden.shared).id
        })
      );
      reminders.addToStorage(reminder);

      return reminder;
    };

    const deleteAs = (
      { id: userId, username }: UserSessionInfo,
      { id }: Reminder,
      versions: number[] = [0]
    ): Promise<void> => useCase.execute({ id, userId, username }, versions);

    it('should let an editor delete a reminder that they created', async () => {
      const reminder = plannedBy(garden.editor.username);

      await deleteAs(garden.editor, reminder);

      expect(reminders.getStored(reminder.id)).toBeUndefined();
    });

    it('should let the owner delete a reminder of an editor', async () => {
      const reminder = plannedBy(garden.editor.username);

      await deleteAs(garden.owner, reminder);

      expect(reminders.getStored(reminder.id)).toBeUndefined();
    });

    it.each([
      ['the current version', [0]],
      ['an outdated version', [7]]
    ])(
      'should refuse an editor the reminder of someone else with %s, without naming them',
      async (_case, versions) => {
        const remove = deleteAs(
          garden.editor,
          plannedBy('another-editor'),
          versions
        );

        await expect(remove).rejects.toBeInstanceOf(DomainForbiddenException);
        await expect(remove).rejects.not.toHaveProperty(
          'message',
          expect.stringContaining('another-editor')
        );
        reminders.assertDeleteNotCalled();
      }
    );

    it('should refuse a reminder of the system even to an editor with its name', async () => {
      const reminder = ReminderMother.systemFollowUp(randomUserId(), {
        userId: garden.owner.id,
        bedId: garden.addBed(garden.shared).id
      });
      reminders.addToStorage(reminder);

      await expect(
        deleteAs({ ...garden.editor, username: SYSTEM_ACTOR }, reminder)
      ).rejects.toBeInstanceOf(DomainForbiddenException);
    });

    it.each([
      ['the current version', [0]],
      ['an outdated version', [7]]
    ])(
      'should refuse the author a finished one whose crop left for an unshared place, with %s',
      async (_case, versions) => {
        const reminder = ReminderMother.writtenBy(
          {
            createdBy: garden.editor.username,
            updatedBy: garden.editor.username
          },
          ReminderMother.cropPrimitives({
            userId: garden.owner.id,
            bedId: garden.addBed(garden.shared).id,
            plantInstanceIds: [
              garden.addCrop(garden.addBed(garden.unshared)).id
            ],
            status: 'completed',
            resolvedAt: ReminderMother.RESOLVED_AT
          })
        );
        reminders.addToStorage(reminder);

        await expect(
          deleteAs(garden.editor, reminder, versions)
        ).rejects.toBeInstanceOf(DomainForbiddenException);
        reminders.assertDeleteNotCalled();

        await deleteAs(garden.owner, reminder);
        expect(reminders.getStored(reminder.id)).toBeUndefined();
      }
    );

    it('should not find it for a former editor who created it', async () => {
      const reminder = plannedBy(garden.editor.username);
      await garden.endAccess();

      await expect(deleteAs(garden.editor, reminder)).rejects.toBeInstanceOf(
        DomainNotFoundException
      );
    });
  });
});
