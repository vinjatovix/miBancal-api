import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import { CropGrowthStatus } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { ReminderReopener } from '../../../../../../src/Contexts/Agro/Reminders/application/services/ReminderReopener.js';
import type { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import type { UserSessionInfo } from '../../../../../../src/Contexts/Auth/application/index.js';
import { DomainForbiddenException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { SharedGarden } from '../../../LocationSharing/fixtures/SharedGarden.js';
import { ReminderRepositoryMock } from '../../__mocks__/ReminderRepositoryMock.js';
import { ReminderMother } from '../../domain/mothers/ReminderMother.js';

const NOW = new Date('2026-12-06T09:30:00.000Z');

describe('ReminderReopener', () => {
  let garden: SharedGarden;
  let reminders: ReminderRepositoryMock;
  let reopener: ReminderReopener;

  beforeEach(() => {
    garden = new SharedGarden();
    reminders = new ReminderRepositoryMock();
    reopener = new ReminderReopener({
      reminderRepository: reminders,
      plantInstanceRepository: garden.plantInstanceRepository,
      gardenAccess: garden.gardenAccess
    });
  });

  const stored = (reminder: Reminder): Reminder => {
    reminders.addToStorage(reminder);

    return reminder;
  };

  const growingIn = (bed: Bed): PlantInstance =>
    garden.addCrop(bed, { growthStatus: CropGrowthStatus.GROWING });

  const finishedFor = (bed: Bed, crops: readonly PlantInstance[]): Reminder =>
    stored(
      ReminderMother.forCrops(
        bed.id,
        crops.map(({ id }) => id),
        {
          userId: garden.owner.id,
          status: 'completed',
          resolvedAt: ReminderMother.RESOLVED_AT
        }
      )
    );

  const reopenAs = (
    { id: userId, username }: UserSessionInfo,
    reminder: Reminder
  ): Promise<Reminder> =>
    reopener.reopen({
      before: reminder.toPrimitives(),
      changes: { status: 'pending' },
      userId,
      actor: username,
      at: NOW
    });

  it('leaves the reminder of a bed pending in the same bed, without reading crops', async () => {
    const bed = garden.addBed(garden.shared);
    const finished = stored(
      ReminderMother.completed({ userId: garden.owner.id, bedId: bed.id })
    );

    const reopened = await reopenAs(garden.editor, finished);

    expect(reopened.version).toBe(1);
    expect(reminders.getStored(finished.id)?.toPrimitives()).toMatchObject({
      status: 'pending',
      bedId: bed.id,
      metadata: { updatedAt: NOW, updatedBy: garden.editor.username }
    });
    expect(garden.plantInstanceRepository.ownedByIdsQueries).toEqual([]);
    reminders.assertNothingCreated();
  });

  it('divides it between the two beds where its crops are now, both signed by the person', async () => {
    const [first, second] = [
      growingIn(garden.addBed(garden.shared)),
      growingIn(garden.addBed(garden.shared))
    ];
    const finished = finishedFor(garden.addBed(garden.shared), [first, second]);

    await reopenAs(garden.editor, finished);

    const all = (await reminders.findAllOwnedBy(garden.owner.id)).map(
      (reminder) => reminder.toPrimitives()
    );
    const signed = {
      status: 'pending',
      metadata: { updatedAt: NOW, updatedBy: garden.editor.username }
    };
    expect(all).toHaveLength(2);
    expect(all.find(({ id }) => id === finished.id)).toMatchObject({
      ...signed,
      bedId: first.bedId,
      plantInstanceIds: [first.id]
    });
    expect(all.find(({ id }) => id !== finished.id)).toMatchObject({
      ...signed,
      bedId: second.bedId,
      plantInstanceIds: [second.id]
    });
  });

  it('forbids an editor who cannot open one of its crops, and writes nothing', async () => {
    const home = garden.addBed(garden.shared);
    const finished = finishedFor(home, [
      growingIn(home),
      growingIn(garden.addBed(garden.unshared))
    ]);

    await expect(reopenAs(garden.editor, finished)).rejects.toBeInstanceOf(
      DomainForbiddenException
    );
    reminders.assertUpdateNotCalled();
    reminders.assertNothingCreated();
  });
});
