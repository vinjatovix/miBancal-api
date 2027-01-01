import { randomCultivationLogEntryId } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/CultivationLogEntryId.js';
import type { CultivationLogEntry } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/CultivationLogEntry.js';
import { ReminderReopener } from '../../../../../../src/Contexts/Agro/Reminders/application/services/ReminderReopener.js';
import { RemindersClosedByEntry } from '../../../../../../src/Contexts/Agro/Reminders/application/services/RemindersClosedByEntry.js';
import { UntouchedFollowUps } from '../../../../../../src/Contexts/Agro/Reminders/application/services/UntouchedFollowUps.js';
import { PreviewEntryDeletion } from '../../../../../../src/Contexts/Agro/Reminders/application/useCases/PreviewEntryDeletion.js';
import type { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import type { LoggedEntryKey } from '../../../../../../src/Contexts/Agro/Reminders/domain/LoggedAction.js';
import type { UserSessionInfo } from '../../../../../../src/Contexts/Auth/application/index.js';
import {
  DomainForbiddenException,
  DomainNotFoundException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { CultivationLogEntryRepositoryMock } from '../../../CultivationLogs/__mocks__/CultivationLogEntryRepositoryMock.js';
import { CultivationLogEntryMother } from '../../../CultivationLogs/domain/mothers/CultivationLogEntryMother.js';
import { SharedGarden } from '../../../LocationSharing/fixtures/SharedGarden.js';
import { ReminderRepositoryMock } from '../../__mocks__/ReminderRepositoryMock.js';
import { ReminderMother } from '../../domain/mothers/ReminderMother.js';

describe('PreviewEntryDeletion', () => {
  let garden: SharedGarden;
  let reminders: ReminderRepositoryMock;
  let log: CultivationLogEntryRepositoryMock;
  let useCase: PreviewEntryDeletion;

  beforeEach(() => {
    garden = new SharedGarden();
    reminders = new ReminderRepositoryMock();
    log = new CultivationLogEntryRepositoryMock();
    const shared = {
      reminderRepository: reminders,
      plantInstanceRepository: garden.plantInstanceRepository,
      cultivationLogEntryRepository: log,
      gardenAccess: garden.gardenAccess
    };
    useCase = new PreviewEntryDeletion({
      ...shared,
      remindersClosedByEntry: new RemindersClosedByEntry({
        ...shared,
        reminderReopener: new ReminderReopener(shared),
        untouchedFollowUps: new UntouchedFollowUps(shared)
      })
    });
  });

  const entryBy = ({ username }: UserSessionInfo): CultivationLogEntry => {
    const entry = CultivationLogEntryMother.forBed({
      userId: garden.owner.id,
      locationId: garden.shared.id,
      recordedBy: username
    });
    log.addToStorage(entry);

    return entry;
  };

  const closedBySystem = (entry?: LoggedEntryKey): Reminder => {
    const reminder = ReminderMother.forBed(garden.addBed(garden.shared).id, {
      userId: garden.owner.id
    });
    reminder.completeBySystem(ReminderMother.SYSTEM_AT, entry);
    reminders.addToStorage(reminder);

    return reminder;
  };

  const previewAs = async (
    { id: userId, username }: UserSessionInfo,
    id: string
  ): Promise<string[]> =>
    (await useCase.execute({ id, userId, username })).map(
      (reminder) => reminder.id
    );

  it('tells the owner and the author which reminder would go back to pending', async () => {
    const entry = entryBy(garden.editor);
    const closed = closedBySystem(entry);
    closedBySystem(entryBy(garden.editor));

    for (const person of [garden.owner, garden.editor]) {
      expect(await previewAs(person, entry.id)).toEqual([closed.id]);
    }
    reminders.assertUpdateNotCalled();
    expect(log.stored()).toHaveLength(2);
  });

  it('tells none for an entry without link to what it closed', async () => {
    const entry = entryBy(garden.owner);
    closedBySystem();

    expect(await previewAs(garden.owner, entry.id)).toEqual([]);
  });

  it('refuses an editor the entry of another person', async () => {
    const entry = entryBy(garden.owner);
    closedBySystem(entry);

    await expect(previewAs(garden.editor, entry.id)).rejects.toBeInstanceOf(
      DomainForbiddenException
    );
  });

  it('does not find an unknown entry, nor one that a stranger asks for', async () => {
    const { id } = entryBy(garden.owner);

    for (const [person, asked] of [
      [garden.owner, randomCultivationLogEntryId()],
      [garden.stranger, id]
    ] as const) {
      await expect(previewAs(person, asked)).rejects.toBeInstanceOf(
        DomainNotFoundException
      );
    }
  });
});
