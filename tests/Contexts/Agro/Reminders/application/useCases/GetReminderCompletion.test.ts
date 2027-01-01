import type { CultivationLogEntry } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/CultivationLogEntry.js';
import { RecordedCompletion } from '../../../../../../src/Contexts/Agro/Reminders/application/services/RecordedCompletion.js';
import {
  GetReminderCompletion,
  type ReminderCompletion
} from '../../../../../../src/Contexts/Agro/Reminders/application/useCases/GetReminderCompletion.js';
import type { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import type { UserSessionInfo } from '../../../../../../src/Contexts/Auth/application/index.js';
import { DomainNotFoundException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { CultivationLogEntryRepositoryMock } from '../../../CultivationLogs/__mocks__/CultivationLogEntryRepositoryMock.js';
import { CultivationLogEntryMother } from '../../../CultivationLogs/domain/mothers/CultivationLogEntryMother.js';
import { SharedGarden } from '../../../LocationSharing/fixtures/SharedGarden.js';
import { ReminderRepositoryMock } from '../../__mocks__/ReminderRepositoryMock.js';
import {
  ReminderMother,
  type ReminderOverrides
} from '../../domain/mothers/ReminderMother.js';

const NOTHING_RECORDED = { undo: 'notRecorded', entries: [] };
const FORBIDDEN = { undo: 'forbidden', entries: [] };

describe('GetReminderCompletion', () => {
  let garden: SharedGarden;
  let reminders: ReminderRepositoryMock;
  let log: CultivationLogEntryRepositoryMock;
  let useCase: GetReminderCompletion;

  beforeEach(() => {
    garden = new SharedGarden();
    reminders = new ReminderRepositoryMock();
    log = new CultivationLogEntryRepositoryMock();
    useCase = new GetReminderCompletion({
      reminderRepository: reminders,
      gardenAccess: garden.gardenAccess,
      recordedCompletion: new RecordedCompletion({
        cultivationLogEntryRepository: log,
        gardenAccess: garden.gardenAccess
      })
    });
  });

  const reminderOfBed = (overrides: ReminderOverrides): Reminder => {
    const reminder = ReminderMother.forBed(garden.addBed(garden.shared).id, {
      ...overrides,
      userId: garden.owner.id
    });
    reminders.addToStorage(reminder);

    return reminder;
  };

  const wateredWith20Litres = (
    recordedBy: string
  ): { reminder: Reminder; entry: CultivationLogEntry } => {
    const entry = CultivationLogEntryMother.forBed({
      userId: garden.owner.id,
      locationId: garden.shared.id,
      recordedAt: ReminderMother.RESOLVED_AT,
      recordedBy,
      details: { amountLiters: 20 }
    });
    log.addToStorage(entry);

    return {
      entry,
      reminder: reminderOfBed({
        status: 'completed',
        resolvedAt: ReminderMother.RESOLVED_AT,
        recordedEntryIds: [entry.id]
      })
    };
  };

  const readAs = (
    { id: userId, username }: UserSessionInfo,
    { id }: Reminder
  ): Promise<ReminderCompletion> => useCase.execute({ id, userId, username });

  it('answers the entries to the owner and to the editor who completed it', async () => {
    const { reminder, entry } = wateredWith20Litres(garden.editor.username);

    for (const person of [garden.editor, garden.owner]) {
      expect(await readAs(person, reminder)).toEqual({
        undo: 'undoable',
        entries: [entry]
      });
    }
  });

  it('can be undone once its entries were deleted', async () => {
    const { reminder, entry } = wateredWith20Litres('another-editor');
    await log.deleteOwned(entry.id, entry.userId);

    expect(await readAs(garden.editor, reminder)).toEqual({
      undo: 'undoable',
      entries: []
    });
  });

  it('is forbidden to another editor, without its entries', async () => {
    const { reminder } = wateredWith20Litres('another-editor');

    expect(await readAs(garden.editor, reminder)).toEqual(FORBIDDEN);
  });

  it('is forbidden to its author once a crop left for a place that they cannot open', async () => {
    const { entry } = wateredWith20Litres(garden.editor.username);
    const reminder = ReminderMother.forCrop(
      garden.addBed(garden.shared).id,
      garden.addCrop(garden.addBed(garden.unshared)).id,
      {
        userId: garden.owner.id,
        status: 'completed',
        resolvedAt: ReminderMother.RESOLVED_AT,
        recordedEntryIds: [entry.id]
      }
    );
    reminders.addToStorage(reminder);

    expect(await readAs(garden.editor, reminder)).toEqual(FORBIDDEN);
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
  ])('tells that a reminder %s recorded nothing', async (_label, fieldsOf) => {
    const { scope: _scope, bedId: _bedId, ...fields } = fieldsOf();

    expect(await readAs(garden.editor, reminderOfBed(fields))).toEqual(
      NOTHING_RECORDED
    );
  });

  it('hides the reminder from a stranger', async () => {
    const { reminder } = wateredWith20Litres(garden.owner.username);

    await expect(readAs(garden.stranger, reminder)).rejects.toBeInstanceOf(
      DomainNotFoundException
    );
  });
});
