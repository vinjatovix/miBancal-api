import type { CultivationLogEntry } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/CultivationLogEntry.js';
import { ReminderReopener } from '../../../../../../src/Contexts/Agro/Reminders/application/services/ReminderReopener.js';
import { RemindersClosedByEntry } from '../../../../../../src/Contexts/Agro/Reminders/application/services/RemindersClosedByEntry.js';
import { UntouchedFollowUps } from '../../../../../../src/Contexts/Agro/Reminders/application/services/UntouchedFollowUps.js';
import type { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import type { UserSessionInfo } from '../../../../../../src/Contexts/Auth/application/index.js';
import { CultivationLogEntryMother } from '../../../CultivationLogs/domain/mothers/CultivationLogEntryMother.js';
import { SharedGarden } from '../../../LocationSharing/fixtures/SharedGarden.js';
import { ReminderRepositoryMock } from '../../__mocks__/ReminderRepositoryMock.js';
import { ReminderMother } from '../../domain/mothers/ReminderMother.js';

const NOW = new Date('2026-12-12T18:20:00.000Z');
const OVERDUE = '2026-12-01';
const DUE = '2026-12-05';

describe('RemindersClosedByEntry', () => {
  let garden: SharedGarden;
  let reminders: ReminderRepositoryMock;
  let closedByEntry: RemindersClosedByEntry;
  let entry: CultivationLogEntry;

  beforeEach(() => {
    garden = new SharedGarden();
    reminders = new ReminderRepositoryMock();
    const shared = {
      reminderRepository: reminders,
      plantInstanceRepository: garden.plantInstanceRepository,
      gardenAccess: garden.gardenAccess
    };
    closedByEntry = new RemindersClosedByEntry({
      ...shared,
      reminderReopener: new ReminderReopener(shared),
      untouchedFollowUps: new UntouchedFollowUps(shared)
    });
    entry = CultivationLogEntryMother.forBed({
      userId: garden.owner.id,
      locationId: garden.shared.id,
      recordedBy: garden.editor.username
    });
  });

  const stored = (reminder: Reminder): Reminder => {
    reminders.addToStorage(reminder);

    return reminder;
  };

  const closed = (reminder: Reminder): Reminder => {
    reminder.completeBySystem(ReminderMother.SYSTEM_AT, entry);

    return stored(reminder);
  };

  const closedOnBed = (scheduledDate = DUE): Reminder =>
    closed(
      ReminderMother.forBed(garden.addBed(garden.shared).id, {
        userId: garden.owner.id,
        scheduledDate
      })
    );

  /** Of a shared bed, with a crop that left for a place the editor cannot open. */
  const closedOutOfReach = (): Reminder =>
    closed(
      ReminderMother.forCrop(
        garden.addBed(garden.shared).id,
        garden.addCrop(garden.addBed(garden.unshared)).id,
        { userId: garden.owner.id }
      )
    );

  const followUpOf = ({ id }: Reminder): Reminder =>
    stored(ReminderMother.systemFollowUp(id, { userId: garden.owner.id }));

  const follow = ({ id: userId, username }: UserSessionInfo): Promise<void> =>
    closedByEntry.follow({ entry, userId, actor: username, at: NOW });

  const offeredTo = async ({ id }: UserSessionInfo): Promise<string[]> =>
    (await closedByEntry.reopenableBy(entry, id)).map(
      (reminder) => reminder.id
    );

  const statusOf = ({ id }: Reminder): string | undefined =>
    reminders.getStored(id)?.status;

  it('reopens the two overdue ones that the entry completed, signed by the person', async () => {
    const both = [closedOnBed(OVERDUE), closedOnBed()];
    const next = followUpOf(both[1]!);

    await follow(garden.editor);

    for (const { id } of both) {
      const primitives = reminders.getStoredPrimitives(id);
      expect(primitives).toMatchObject({
        status: 'pending',
        metadata: { updatedBy: garden.editor.username, updatedAt: NOW }
      });
      expect(primitives).not.toHaveProperty('resolvedByEntry');
    }
    expect(reminders.getStored(next.id)).toBeUndefined();
  });

  it('offers them by their day and then by their id', async () => {
    const sameDay = [closedOnBed(), closedOnBed()]
      .map(({ id }) => id as string)
      .sort((one, other) => one.localeCompare(other));
    const earlier = closedOnBed(OVERDUE);

    expect(await offeredTo(garden.owner)).toEqual([earlier.id, ...sameDay]);
  });

  it('leaves out one that the editor cannot change, and its next one', async () => {
    const reachable = closedOnBed();
    const outOfReach = closedOutOfReach();
    const next = followUpOf(outOfReach);
    const before = outOfReach.toPrimitives();

    expect(await offeredTo(garden.editor)).toEqual([reachable.id]);
    await follow(garden.editor);

    expect(statusOf(reachable)).toBe('pending');
    expect(reminders.getStoredPrimitives(outOfReach.id)).toEqual(before);
    expect(statusOf(next)).toBe('pending');
    expect(await offeredTo(garden.owner)).toEqual([outOfReach.id]);
  });

  it('leaves out one that a person reopened and closed since', async () => {
    const reminder = closedOnBed();
    reminder.reopen(garden.owner.username, NOW);
    reminder.complete(garden.owner.username, NOW);
    stored(reminder);

    expect(await offeredTo(garden.owner)).toEqual([]);
    await follow(garden.owner);

    reminders.assertUpdateNotCalled();
    expect(statusOf(reminder)).toBe('completed');
  });

  it('writes nothing when the entry closed none', async () => {
    followUpOf(stored(ReminderMother.completedBySystem()));

    await follow(garden.owner);

    reminders.assertUpdateNotCalled();
    reminders.assertNothingCreated();
    reminders.assertDeleteNotCalled();
  });
});
