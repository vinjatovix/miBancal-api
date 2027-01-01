import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import {
  type PlantInstanceId,
  randomPlantInstanceId
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import {
  canChangeReminder,
  openReminder,
  openReminderToChange
} from '../../../../../../src/Contexts/Agro/Reminders/application/services/openReminder.js';
import type { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import { randomReminderId } from '../../../../../../src/Contexts/Agro/Reminders/domain/ReminderId.js';
import type { UserSessionInfo } from '../../../../../../src/Contexts/Auth/application/index.js';
import {
  DomainForbiddenException,
  DomainNotFoundException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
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

  describe('to change it', () => {
    const cropsReminder = (
      cropIds: readonly PlantInstanceId[],
      status: 'pending' | 'completed' | 'dismissed',
      bed: Bed
    ): Reminder => {
      const reminder = ReminderMother.forCrops(bed.id, [...cropIds], {
        userId: garden.owner.id,
        status,
        ...(status !== 'pending' && { resolvedAt: ReminderMother.RESOLVED_AT })
      });
      reminders.addToStorage(reminder);

      return reminder;
    };

    const changeAs = ({ id: userId }: UserSessionInfo, { id }: Reminder) =>
      openReminderToChange(
        { reminderRepository: reminders, gardenAccess: garden.gardenAccess },
        id,
        userId
      );

    it.each(['completed', 'dismissed'] as const)(
      'forbids an editor a %s one when any of its crops is out of their reach, and names nothing',
      async (status) => {
        const bed = garden.addBed(garden.shared);
        const hiddenBed = garden.addBed(garden.unshared);
        const [stays, left] = [garden.addCrop(bed), garden.addCrop(hiddenBed)];
        const reminder = cropsReminder([stays.id, left.id], status, bed);

        const change = changeAs(garden.editor, reminder);

        await expect(change).rejects.toBeInstanceOf(DomainForbiddenException);
        for (const secret of [bed.id, hiddenBed.id, stays.id, left.id]) {
          await expect(change).rejects.not.toHaveProperty(
            'message',
            expect.stringContaining(secret)
          );
        }
        expect((await openAs(garden.editor, reminder.id)).id).toBe(reminder.id);
        expect((await changeAs(garden.owner, reminder)).id).toBe(reminder.id);
      }
    );

    it('forbids an editor, but not the owner, a finished one with a crop that is no longer stored', async () => {
      const reminder = cropsReminder(
        [randomPlantInstanceId()],
        'completed',
        garden.addBed(garden.shared)
      );

      await expect(changeAs(garden.editor, reminder)).rejects.toBeInstanceOf(
        DomainForbiddenException
      );
      expect((await changeAs(garden.owner, reminder)).id).toBe(reminder.id);
    });

    it('opens to an editor a finished one whose crops are in places that they open', async () => {
      const bed = garden.addBed(garden.shared);
      const reminder = cropsReminder(
        [bed, garden.addBed(garden.shared), garden.addDeletedBed(garden.shared)]
          .map((place) => garden.addCrop(place))
          .map(({ id }) => id),
        'completed',
        bed
      );

      expect((await changeAs(garden.editor, reminder)).id).toBe(reminder.id);
    });

    it('looks at no crop of a pending one nor of one for the whole bed', async () => {
      const bed = garden.addBed(garden.shared);
      const inPlaces = jest.spyOn(garden.gardenAccess, 'cropsInOpenPlaces');
      const ofBed = ReminderMother.completed({
        userId: garden.owner.id,
        bedId: bed.id
      });
      reminders.addToStorage(ofBed);

      await changeAs(garden.editor, ofBed);
      await changeAs(
        garden.editor,
        cropsReminder([garden.addCrop(bed).id], 'pending', bed)
      );

      expect(inPlaces).not.toHaveBeenCalled();
    });

    it('does not find a finished one of an unshared bed, even with its crop in a shared one', async () => {
      const crop = garden.addCrop(garden.addBed(garden.shared));
      const reminder = cropsReminder(
        [crop.id],
        'completed',
        garden.addBed(garden.unshared)
      );

      await expect(changeAs(garden.editor, reminder)).rejects.toBeInstanceOf(
        DomainNotFoundException
      );
    });

    describe('asked without opening it', () => {
      const canChange = ({ id: userId }: UserSessionInfo, reminder: Reminder) =>
        canChangeReminder(reminder, userId, garden.gardenAccess);

      it('says no to an editor, but not to the owner, for a finished one with a crop out of their reach', async () => {
        const bed = garden.addBed(garden.shared);
        const reminder = cropsReminder(
          [
            garden.addCrop(bed).id,
            garden.addCrop(garden.addBed(garden.unshared)).id
          ],
          'completed',
          bed
        );

        expect(await canChange(garden.owner, reminder)).toBe(true);
        expect(await canChange(garden.editor, reminder)).toBe(false);
      });

      it('says yes to an editor for a finished one whose crops they can open', async () => {
        const bed = garden.addBed(garden.shared);

        expect(
          await canChange(
            garden.editor,
            cropsReminder([garden.addCrop(bed).id], 'completed', bed)
          )
        ).toBe(true);
      });

      it('says no to whoever cannot open its bed', async () => {
        const ofBed = reminderOf(garden.addBed(garden.unshared));
        const crop = garden.addCrop(garden.addBed(garden.shared));
        const ofCrops = cropsReminder(
          [crop.id],
          'completed',
          garden.addBed(garden.unshared)
        );

        expect(await canChange(garden.editor, ofBed)).toBe(false);
        expect(await canChange(garden.editor, ofCrops)).toBe(false);
        expect(await canChange(garden.stranger, ofBed)).toBe(false);
      });
    });
  });
});
