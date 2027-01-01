import { LogEntryComposer } from '../../../../../../src/Contexts/Agro/CultivationLogs/application/services/LogEntryComposer.js';
import type { CultivationLogEntry } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/CultivationLogEntry.js';
import { LoggedWorkLedger } from '../../../../../../src/Contexts/Agro/Reminders/application/services/LoggedWorkLedger.js';
import { LoggedWorkReader } from '../../../../../../src/Contexts/Agro/Reminders/application/services/LoggedWorkReader.js';
import { LoggedWorkSettlement } from '../../../../../../src/Contexts/Agro/Reminders/application/services/LoggedWorkSettlement.js';
import { NextWateringPlanner } from '../../../../../../src/Contexts/Agro/Reminders/application/services/NextWateringPlanner.js';
import { PlannedWorkRecorder } from '../../../../../../src/Contexts/Agro/Reminders/application/services/PlannedWorkRecorder.js';
import { RecordedCompletion } from '../../../../../../src/Contexts/Agro/Reminders/application/services/RecordedCompletion.js';
import { UntouchedFollowUps } from '../../../../../../src/Contexts/Agro/Reminders/application/services/UntouchedFollowUps.js';
import type { CompletedReminder } from '../../../../../../src/Contexts/Agro/Reminders/application/useCases/CompleteReminder.js';
import { CorrectReminderCompletion } from '../../../../../../src/Contexts/Agro/Reminders/application/useCases/CorrectReminderCompletion.js';
import type { WorkDone } from '../../../../../../src/Contexts/Agro/Reminders/application/useCases/interfaces/CompleteReminderInput.js';
import type { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import type { UserSessionInfo } from '../../../../../../src/Contexts/Auth/application/index.js';
import {
  DomainConflictException,
  DomainForbiddenException,
  DomainNotFoundException,
  DomainStaleVersionException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { ProcessedEventsRepositoryFake } from '../../../../shared/__mocks__/ProcessedEventsRepositoryFake.js';
import { UnitOfWorkMock } from '../../../../shared/__mocks__/UnitOfWorkMock.js';
import { rejectedArgumentErrorsOf } from '../../../../shared/fixtures/invalidArgumentErrorsOf.js';
import { AnomalyRepositoryMock } from '../../../Anomalies/__mocks__/AnomalyRepositoryMock.js';
import { CultivationLogEntryRepositoryMock } from '../../../CultivationLogs/__mocks__/CultivationLogEntryRepositoryMock.js';
import { CultivationLogEntryMother } from '../../../CultivationLogs/domain/mothers/CultivationLogEntryMother.js';
import { GardenInputRepositoryMock } from '../../../GardenInputs/__mocks__/GardenInputRepositoryMock.js';
import { SharedGarden } from '../../../LocationSharing/fixtures/SharedGarden.js';
import { PlantRepositoryMock } from '../../../Plants/__mocks__/PlantRepositoryMock.js';
import { ReminderRepositoryMock } from '../../__mocks__/ReminderRepositoryMock.js';
import {
  ReminderMother,
  type ReminderOverrides
} from '../../domain/mothers/ReminderMother.js';

const MONDAY = '2026-12-07';
const TUESDAY = '2026-12-08';
const NOW = new Date('2026-12-12T18:20:00.000Z');
const ANOTHER_EDITOR = 'another-editor';
const TWENTY_LITERS: WorkDone = {
  type: 'watering',
  date: MONDAY,
  details: { amountLiters: 20 }
};
const FEEDING_WITHOUT_PRODUCT: WorkDone = {
  type: 'fertilization',
  date: MONDAY,
  details: { method: 'soil' }
};

type Worked = {
  reminder: Reminder;
  entry: CultivationLogEntry;
  next: Reminder;
};

describe('CorrectReminderCompletion', () => {
  let garden: SharedGarden;
  let reminders: ReminderRepositoryMock;
  let log: CultivationLogEntryRepositoryMock;
  let processedEvents: ProcessedEventsRepositoryFake;
  let unitOfWork: UnitOfWorkMock;
  let useCase: CorrectReminderCompletion;

  beforeEach(() => {
    garden = new SharedGarden();
    reminders = new ReminderRepositoryMock();
    log = new CultivationLogEntryRepositoryMock();
    processedEvents = new ProcessedEventsRepositoryFake();
    unitOfWork = new UnitOfWorkMock();
    const shared = {
      bedRepository: garden.bedRepository,
      locationRepository: garden.locationRepository,
      plantInstanceRepository: garden.plantInstanceRepository,
      gardenAccess: garden.gardenAccess,
      plantRepository: new PlantRepositoryMock(),
      cultivationLogEntryRepository: log,
      reminderRepository: reminders,
      clock: () => NOW
    };
    const loggedWorkLedger = new LoggedWorkLedger({
      processedEventsRepository: processedEvents,
      clock: shared.clock
    });
    useCase = new CorrectReminderCompletion({
      ...shared,
      recordedCompletion: new RecordedCompletion(shared),
      untouchedFollowUps: new UntouchedFollowUps(shared),
      plannedWorkRecorder: new PlannedWorkRecorder({
        ...shared,
        logEntryComposer: new LogEntryComposer({
          ...shared,
          gardenInputRepository: new GardenInputRepositoryMock(),
          anomalyRepository: new AnomalyRepositoryMock()
        }),
        loggedWorkReader: new LoggedWorkReader(shared),
        loggedWorkSettlement: new LoggedWorkSettlement({
          loggedWorkLedger,
          nextWateringPlanner: new NextWateringPlanner({
            ...shared,
            loggedWorkLedger
          })
        })
      }),
      unitOfWork
    });
  });

  const stored = (reminder: Reminder): Reminder => {
    reminders.addToStorage(reminder);

    return reminder;
  };

  /** Work of Monday on a shared bed, recorded by that person. */
  const workedBy = (
    recordedBy: string,
    type: 'watering' | 'fertilization' = 'watering'
  ): Worked => {
    const bed = garden.addBed(garden.shared);
    const entry = CultivationLogEntryMother.of(
      { type, scope: 'bed' },
      {
        userId: garden.owner.id,
        bedId: bed.id,
        locationId: garden.shared.id,
        date: MONDAY,
        recordedAt: ReminderMother.RESOLVED_AT,
        recordedBy
      }
    );
    log.addToStorage(entry);
    const reminder = stored(
      ReminderMother.forBed(bed.id, {
        userId: garden.owner.id,
        type,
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

  const correct = (
    { id }: Reminder,
    done: WorkDone = TWENTY_LITERS,
    { by = garden.owner, versions = [1] } = {}
  ): Promise<CompletedReminder> =>
    useCase.execute(
      { ...done, id, userId: by.id, username: by.username },
      versions
    );

  const expectNothingWritten = (
    entries: readonly CultivationLogEntry[]
  ): void => {
    reminders.assertUpdateNotCalled();
    reminders.assertNothingCreated();
    reminders.assertDeleteNotCalled();
    expect(log.stored()).toEqual(entries);
    expect(processedEvents.claimed()).toEqual([]);
  };

  it('replaces the entry and keeps the reminder completed', async () => {
    const { reminder, entry } = workedBy(garden.owner.username);

    const corrected = await correct(reminder);

    expect(log.stored()).toEqual(corrected.entries);
    expect(corrected.entries.map(({ id }) => id)).not.toContain(entry.id);
    expect(corrected.entries.map(({ details }) => details)).toEqual([
      { amountLiters: 20 }
    ]);
    expect(corrected.nextReminders).toEqual([]);
    expect(corrected.reminder.version).toBe(2);
    expect(reminders.getStoredPrimitives(reminder.id)).toMatchObject({
      status: 'completed',
      resolvedAt: NOW,
      recordedEntryIds: corrected.entries.map(({ id }) => id)
    });
    expect(corrected.entries[0]?.recordedAt).toEqual(NOW);
    expect(unitOfWork.runCount).toBe(1);
  });

  it('does not look at the next watering when the day stays', async () => {
    const { reminder, next } = workedBy(garden.owner.username);
    const search = jest.spyOn(reminders, 'findPendingFollowUpsOf');

    await correct(reminder);

    expect(search).not.toHaveBeenCalled();
    reminders.assertDeleteNotCalled();
    expect(reminders.getStored(next.id)).toBeDefined();
  });

  it('does not look at the next watering when its entry was already deleted', async () => {
    const { reminder, entry, next } = workedBy(garden.owner.username);
    await log.deleteOwned(entry.id, entry.userId);
    const search = jest.spyOn(reminders, 'findPendingFollowUpsOf');

    const { entries } = await correct(reminder, {
      type: 'watering',
      date: TUESDAY
    });

    expect(log.stored()).toEqual(entries);
    expect(search).not.toHaveBeenCalled();
    expect(reminders.getStored(next.id)).toBeDefined();
  });

  it('deletes the untouched next watering when the day changes', async () => {
    const { reminder, next } = workedBy(garden.owner.username);

    await correct(reminder, { type: 'watering', date: TUESDAY });

    expect(reminders.getStored(next.id)).toBeUndefined();
  });

  it.each<[string, (garden: SharedGarden) => UserSessionInfo, string]>([
    [
      'the owner, over what an editor completed',
      ({ owner }) => owner,
      'garden-editor'
    ],
    ['the editor who completed it', ({ editor }) => editor, 'garden-editor']
  ])(
    'names %s as the author of the new entry',
    async (_label, personIn, completedBy) => {
      const person = personIn(garden);
      const { reminder } = workedBy(completedBy);

      const corrected = await correct(reminder, TWENTY_LITERS, { by: person });

      expect(
        corrected.entries.map(({ userId, recordedBy }) => ({
          userId,
          recordedBy
        }))
      ).toEqual([{ userId: garden.owner.id, recordedBy: person.username }]);
      expect(corrected.reminder.metadata.updatedBy).toBe(person.username);
    }
  );

  describe('when several refusals apply', () => {
    it('hides the reminder from a stranger first', async () => {
      const { reminder, entry } = workedBy(
        garden.owner.username,
        'fertilization'
      );

      await expect(
        correct(reminder, FEEDING_WITHOUT_PRODUCT, {
          by: garden.stranger,
          versions: [7]
        })
      ).rejects.toBeInstanceOf(DomainNotFoundException);
      expectNothingWritten([entry]);
    });

    it('then forbids an editor who did not complete it', async () => {
      const { reminder, entry } = workedBy(ANOTHER_EDITOR, 'fertilization');

      await expect(
        correct(reminder, FEEDING_WITHOUT_PRODUCT, {
          by: garden.editor,
          versions: [7]
        })
      ).rejects.toBeInstanceOf(DomainForbiddenException);
      expectNothingWritten([entry]);
    });

    it('then refuses another version', async () => {
      const { reminder, entry } = workedBy(garden.owner.username);

      await expect(
        correct(reminder, FEEDING_WITHOUT_PRODUCT, { versions: [7] })
      ).rejects.toBeInstanceOf(DomainStaleVersionException);
      expectNothingWritten([entry]);
    });

    it('then refuses another type', async () => {
      const { reminder, entry } = workedBy(garden.owner.username);

      await expect(
        correct(reminder, FEEDING_WITHOUT_PRODUCT)
      ).rejects.toBeInstanceOf(DomainConflictException);
      expectNothingWritten([entry]);
    });

    it.each<[string, ReminderOverrides]>([
      ['pending', { status: 'pending' }],
      [
        'dismissed',
        { status: 'dismissed', resolvedAt: ReminderMother.RESOLVED_AT }
      ],
      [
        'completed by its status',
        { status: 'completed', resolvedAt: ReminderMother.RESOLVED_AT }
      ],
      [
        'closed by an entry written by hand',
        {
          status: 'completed',
          resolvedAt: ReminderMother.RESOLVED_AT,
          resolutionCode: 'actionLogged'
        }
      ]
    ])('then refuses a reminder %s', async (_label, overrides) => {
      const reminder = stored(
        ReminderMother.forBed(garden.addBed(garden.shared).id, {
          userId: garden.owner.id,
          type: 'fertilization',
          ...overrides
        })
      );

      await expect(
        correct(reminder, FEEDING_WITHOUT_PRODUCT, { versions: [0] })
      ).rejects.toBeInstanceOf(DomainConflictException);
      expectNothingWritten([]);
    });

    it('and last a feeding without its product, by its field', async () => {
      const { reminder, entry } = workedBy(
        garden.owner.username,
        'fertilization'
      );

      const errors = await rejectedArgumentErrorsOf(
        correct(reminder, FEEDING_WITHOUT_PRODUCT)
      );

      expect(Object.keys(errors)).toEqual(['details.product']);
      expectNothingWritten([entry]);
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
      const { reminder, entry } = workedBy(garden.editor.username);
      beforeWriting(() => garden.endAccess());

      await expect(
        correct(reminder, TWENTY_LITERS, { by: garden.editor })
      ).rejects.toBeInstanceOf(DomainForbiddenException);
      expectNothingWritten([entry]);
    });

    it('refuses who can no longer open the place of its crop, and writes nothing', async () => {
      const { entry } = workedBy(garden.editor.username);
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
        correct(reminder, TWENTY_LITERS, { by: garden.editor })
      ).rejects.toBeInstanceOf(DomainForbiddenException);
      expectNothingWritten([entry]);
    });
  });

  it('starts each attempt from what was stored', async () => {
    const { reminder, entry, next } = workedBy(garden.owner.username);
    unitOfWork.retryWorkOnce();
    const update = jest
      .spyOn(reminders, 'updateWithDiff')
      .mockResolvedValue('written');
    const deleteReminder = jest
      .spyOn(reminders, 'delete')
      .mockResolvedValue(true);
    const deleteEntry = jest.spyOn(log, 'deleteOwned').mockResolvedValue(true);
    const createEntries = jest.spyOn(log, 'createMany').mockResolvedValue();

    const corrected = await correct(reminder, {
      type: 'watering',
      date: TUESDAY
    });

    const [first, second] = update.mock.calls;
    expect(update).toHaveBeenCalledTimes(2);
    expect(second).toEqual(first);
    expect(first?.[0]).toMatchObject({ recordedEntryIds: [entry.id] });
    expect(createEntries.mock.calls).toEqual(
      [1, 2].map(() => [corrected.entries])
    );
    expect(deleteEntry.mock.calls).toEqual(
      [1, 2].map(() => [entry.id, garden.owner.id])
    );
    expect(deleteReminder.mock.calls).toEqual(
      [1, 2].map(() => [next.id, next.version])
    );
    expect(corrected.reminder.version).toBe(2);
  });
});
