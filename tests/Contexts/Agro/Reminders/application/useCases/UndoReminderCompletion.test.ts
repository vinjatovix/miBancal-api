import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import type { CultivationLogEntry } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/CultivationLogEntry.js';
import type { Location } from '../../../../../../src/Contexts/Agro/Locations/domain/entities/Location.js';
import { RecordedCompletion } from '../../../../../../src/Contexts/Agro/Reminders/application/services/RecordedCompletion.js';
import { ReminderReopener } from '../../../../../../src/Contexts/Agro/Reminders/application/services/ReminderReopener.js';
import { UntouchedFollowUps } from '../../../../../../src/Contexts/Agro/Reminders/application/services/UntouchedFollowUps.js';
import { UndoReminderCompletion } from '../../../../../../src/Contexts/Agro/Reminders/application/useCases/UndoReminderCompletion.js';
import type { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import type { UserSessionInfo } from '../../../../../../src/Contexts/Auth/application/index.js';
import {
  DomainConflictException,
  DomainForbiddenException,
  DomainNotFoundException,
  DomainStaleVersionException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { UnitOfWorkMock } from '../../../../shared/__mocks__/UnitOfWorkMock.js';
import { CultivationLogEntryRepositoryMock } from '../../../CultivationLogs/__mocks__/CultivationLogEntryRepositoryMock.js';
import { CultivationLogEntryMother } from '../../../CultivationLogs/domain/mothers/CultivationLogEntryMother.js';
import { SharedGarden } from '../../../LocationSharing/fixtures/SharedGarden.js';
import { ReminderRepositoryMock } from '../../__mocks__/ReminderRepositoryMock.js';
import { ReminderMother } from '../../domain/mothers/ReminderMother.js';

const NOW = new Date('2026-12-12T18:20:00.000Z');
const ANOTHER_EDITOR = 'another-editor';

type Watered = {
  reminder: Reminder;
  entry: CultivationLogEntry;
  next: Reminder;
};

describe('UndoReminderCompletion', () => {
  let garden: SharedGarden;
  let reminders: ReminderRepositoryMock;
  let log: CultivationLogEntryRepositoryMock;
  let unitOfWork: UnitOfWorkMock;
  let useCase: UndoReminderCompletion;

  beforeEach(() => {
    garden = new SharedGarden();
    reminders = new ReminderRepositoryMock();
    log = new CultivationLogEntryRepositoryMock();
    unitOfWork = new UnitOfWorkMock();
    const shared = {
      reminderRepository: reminders,
      cultivationLogEntryRepository: log,
      plantInstanceRepository: garden.plantInstanceRepository,
      gardenAccess: garden.gardenAccess
    };
    useCase = new UndoReminderCompletion({
      ...shared,
      recordedCompletion: new RecordedCompletion(shared),
      untouchedFollowUps: new UntouchedFollowUps(shared),
      reminderReopener: new ReminderReopener(shared),
      unitOfWork,
      clock: () => NOW
    });
  });

  const stored = (reminder: Reminder): Reminder => {
    reminders.addToStorage(reminder);

    return reminder;
  };

  const entryOf = (bed: Bed, place: Location, recordedBy: string) => {
    const entry = CultivationLogEntryMother.forBed({
      userId: garden.owner.id,
      bedId: bed.id,
      locationId: place.id,
      recordedAt: ReminderMother.RESOLVED_AT,
      recordedBy
    });
    log.addToStorage(entry);

    return entry;
  };

  /** A watering of a shared bed, completed with its work by that person. */
  const wateredBy = (username: string): Watered => {
    const bed = garden.addBed(garden.shared);
    const entry = entryOf(bed, garden.shared, username);
    const reminder = stored(
      ReminderMother.forBed(bed.id, {
        userId: garden.owner.id,
        status: 'completed',
        resolvedAt: ReminderMother.RESOLVED_AT,
        recordedEntryIds: [entry.id],
        version: 1
      })
    );
    const next = stored(
      ReminderMother.systemFollowUp(reminder.id, {
        userId: garden.owner.id,
        bedId: bed.id
      })
    );

    return { reminder, entry, next };
  };

  const undo = (
    { id }: Reminder,
    { by = garden.owner, versions = [1] } = {}
  ): Promise<Reminder> =>
    useCase.execute({ id, userId: by.id, username: by.username }, versions);

  const expectNothingWritten = (entries: readonly CultivationLogEntry[]) => {
    reminders.assertUpdateNotCalled();
    reminders.assertNothingCreated();
    reminders.assertDeleteNotCalled();
    expect(log.stored()).toEqual(entries);
  };

  it.each<[string, (garden: SharedGarden) => UserSessionInfo, string]>([
    [
      'the owner, what an editor completed',
      ({ owner }) => owner,
      'garden-editor'
    ],
    ['the editor who completed it', ({ editor }) => editor, 'garden-editor'],
    ['the owner who completed it', ({ owner }) => owner, 'garden-owner']
  ])('lets %s undo it', async (_label, personIn, completedBy) => {
    const person = personIn(garden);
    const { reminder, next } = wateredBy(completedBy);

    const undone = await undo(reminder, { by: person });

    expect(undone.version).toBe(2);
    const primitives = reminders.getStoredPrimitives(reminder.id);
    expect(primitives).toMatchObject({
      status: 'pending',
      metadata: { updatedBy: person.username, updatedAt: NOW }
    });
    expect(primitives).not.toHaveProperty('recordedEntryIds');
    expect(primitives).not.toHaveProperty('resolvedAt');
    expect(log.stored()).toEqual([]);
    expect(reminders.getStored(next.id)).toBeUndefined();
    expect(unitOfWork.runCount).toBe(1);
  });

  it('reopens one whose entries were already deleted', async () => {
    const { reminder, entry, next } = wateredBy(ANOTHER_EDITOR);
    await log.deleteOwned(entry.id, entry.userId);

    const undone = await undo(reminder, { by: garden.editor });

    expect(undone.status).toBe('pending');
    expect(reminders.getStored(next.id)).toBeUndefined();
  });

  it('keeps an entry recorded again with the id of a deleted one', async () => {
    const { reminder, entry } = wateredBy(garden.owner.username);
    const again = CultivationLogEntryMother.forBed({
      id: entry.id,
      userId: garden.owner.id,
      recordedAt: NOW
    });
    log.addToStorage(again);

    await undo(reminder);

    expect(log.stored()).toEqual([again]);
  });

  describe('when several refusals apply', () => {
    it('hides the reminder from a stranger first', async () => {
      const { reminder, entry } = wateredBy(garden.owner.username);

      await expect(
        undo(reminder, { by: garden.stranger, versions: [7] })
      ).rejects.toBeInstanceOf(DomainNotFoundException);
      expectNothingWritten([entry]);
    });

    it('then forbids an editor who did not complete it', async () => {
      const { reminder, entry } = wateredBy(ANOTHER_EDITOR);

      await expect(
        undo(reminder, { by: garden.editor, versions: [7] })
      ).rejects.toBeInstanceOf(DomainForbiddenException);
      expectNothingWritten([entry]);
    });

    it('forbids an editor who cannot open the place of its crops too', async () => {
      const crop = garden.addCrop(garden.addBed(garden.unshared));
      const reminder = stored(
        ReminderMother.forCrop(garden.addBed(garden.shared).id, crop.id, {
          userId: garden.owner.id,
          status: 'completed',
          resolvedAt: ReminderMother.RESOLVED_AT
        })
      );

      await expect(
        undo(reminder, { by: garden.editor, versions: [7] })
      ).rejects.toBeInstanceOf(DomainForbiddenException);
      expectNothingWritten([]);
    });

    it('then refuses another version', async () => {
      const reminder = stored(
        ReminderMother.completed({ userId: garden.owner.id })
      );

      await expect(undo(reminder, { versions: [7] })).rejects.toBeInstanceOf(
        DomainStaleVersionException
      );
      expectNothingWritten([]);
    });

    it.each([
      ['pending', () => ReminderMother.bedPrimitives()],
      ['dismissed', () => ReminderMother.dismissed().toPrimitives()],
      [
        'completed by its status',
        () => ReminderMother.completed().toPrimitives()
      ],
      [
        'closed by an entry written by hand',
        () => ReminderMother.completedBySystem().toPrimitives()
      ]
    ])('and last a reminder %s', async (_label, primitivesOf) => {
      const reminder = stored(
        ReminderMother.pendingForBed({
          ...primitivesOf(),
          userId: garden.owner.id
        })
      );

      await expect(undo(reminder, { versions: [0] })).rejects.toBeInstanceOf(
        DomainConflictException
      );
      expectNothingWritten([]);
    });
  });

  describe('when the editor loses the access before it is written', () => {
    const beforeWriting = (change: () => Promise<void> | void): void => {
      const run = unitOfWork.run.bind(unitOfWork);
      jest.spyOn(unitOfWork, 'run').mockImplementation(async (work) => {
        await change();

        return run(work);
      });
    };

    it('refuses who can no longer open the garden, and writes nothing', async () => {
      const { reminder, entry } = wateredBy(garden.editor.username);
      beforeWriting(() => garden.endAccess());

      await expect(
        undo(reminder, { by: garden.editor })
      ).rejects.toBeInstanceOf(DomainForbiddenException);
      expectNothingWritten([entry]);
    });

    it('refuses who can no longer open the place of its crop, and writes nothing', async () => {
      const { entry } = wateredBy(garden.editor.username);
      const home = garden.addBed(garden.shared);
      const crop = garden.addCrop(home);
      const reminder = stored(
        ReminderMother.forCrop(home.id, crop.id, {
          userId: garden.owner.id,
          status: 'completed',
          resolvedAt: ReminderMother.RESOLVED_AT,
          recordedEntryIds: [entry.id],
          version: 1
        })
      );
      const hidden = garden.addBed(garden.unshared);
      beforeWriting(() => {
        garden.addCrop(hidden, { id: crop.id });
      });

      await expect(
        undo(reminder, { by: garden.editor })
      ).rejects.toBeInstanceOf(DomainForbiddenException);
      expectNothingWritten([entry]);
    });
  });

  it('starts each attempt from what was stored', async () => {
    const { reminder, entry, next } = wateredBy(garden.owner.username);
    unitOfWork.retryWorkOnce();
    const update = jest
      .spyOn(reminders, 'updateWithDiff')
      .mockResolvedValue('written');
    const deleteReminder = jest
      .spyOn(reminders, 'delete')
      .mockResolvedValue(true);
    const deleteEntry = jest.spyOn(log, 'deleteOwned').mockResolvedValue(true);

    const undone = await undo(reminder);

    const [first, second] = update.mock.calls;
    expect(update).toHaveBeenCalledTimes(2);
    expect(second).toEqual(first);
    expect(first?.[0]).toMatchObject({ status: 'completed', version: 1 });
    expect(deleteEntry.mock.calls).toEqual(
      [1, 2].map(() => [entry.id, garden.owner.id])
    );
    expect(deleteReminder.mock.calls).toEqual(
      [1, 2].map(() => [next.id, next.version])
    );
    expect(undone.version).toBe(2);
  });
});
