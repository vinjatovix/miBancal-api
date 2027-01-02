import type { CultivationLogEntry } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/CultivationLogEntry.js';
import { RecordedCompletion } from '../../../../../../src/Contexts/Agro/Reminders/application/services/RecordedCompletion.js';
import type { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import type { UserSessionInfo } from '../../../../../../src/Contexts/Auth/application/index.js';
import { DomainForbiddenException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { CultivationLogEntryRepositoryMock } from '../../../CultivationLogs/__mocks__/CultivationLogEntryRepositoryMock.js';
import {
  CultivationLogEntryMother,
  type EntryOverrides
} from '../../../CultivationLogs/domain/mothers/CultivationLogEntryMother.js';
import { SharedGarden } from '../../../LocationSharing/fixtures/SharedGarden.js';
import { ReminderMother } from '../../domain/mothers/ReminderMother.js';

describe('RecordedCompletion', () => {
  let garden: SharedGarden;
  let log: CultivationLogEntryRepositoryMock;
  let completion: RecordedCompletion;

  beforeEach(() => {
    garden = new SharedGarden();
    log = new CultivationLogEntryRepositoryMock();
    completion = new RecordedCompletion({
      cultivationLogEntryRepository: log,
      gardenAccess: garden.gardenAccess
    });
  });

  const recorded = (overrides: EntryOverrides = {}): CultivationLogEntry => {
    const entry = CultivationLogEntryMother.forBed({
      userId: garden.owner.id,
      locationId: garden.shared.id,
      recordedAt: ReminderMother.RESOLVED_AT,
      recordedBy: garden.editor.username,
      ...overrides
    });
    log.addToStorage(entry);

    return entry;
  };

  const completedWith = (entries: readonly CultivationLogEntry[]): Reminder =>
    ReminderMother.completed({
      userId: garden.owner.id,
      recordedEntryIds: entries.map(({ id }) => id)
    });

  const personOf = ({ id: userId, username }: UserSessionInfo) => ({
    userId,
    username
  });

  it('reads every entry of the completion', async () => {
    const entries = [recorded(), recorded()];
    recorded();

    expect(await completion.entriesOf(completedWith(entries))).toEqual(entries);
  });

  it('leaves out one that is already deleted', async () => {
    const [gone, kept] = [recorded(), recorded()];
    await log.deleteOwned(gone.id, gone.userId);

    expect(await completion.entriesOf(completedWith([gone, kept]))).toEqual([
      kept
    ]);
  });

  it('leaves out an id that was recorded again at another instant', async () => {
    const again = recorded({
      recordedAt: CultivationLogEntryMother.RECORDED_AT
    });

    expect(await completion.entriesOf(completedWith([again]))).toEqual([]);
  });

  it('reads none for a reminder completed by its status', async () => {
    recorded();

    expect(
      await completion.entriesOf(
        ReminderMother.completed({ userId: garden.owner.id })
      )
    ).toEqual([]);
  });

  it('lets the owner, and the editor who recorded all of them, delete them', async () => {
    const entries = [recorded(), recorded()];

    for (const person of [garden.owner, garden.editor]) {
      expect(await completion.canDeleteAll(entries, personOf(person))).toBe(
        true
      );
      await expect(
        completion.ensureDeletableBy(entries, personOf(person))
      ).resolves.toBeUndefined();
    }
  });

  it.each<[string, () => EntryOverrides]>([
    [
      'that another person recorded',
      () => ({ recordedBy: garden.owner.username })
    ],
    [
      'in a place that they cannot open',
      () => ({ locationId: garden.unshared.id })
    ]
  ])('refuses an editor when one is %s', async (_label, overrides) => {
    const entries = [recorded(), recorded(overrides())];

    expect(
      await completion.canDeleteAll(entries, personOf(garden.editor))
    ).toBe(false);
    await expect(
      completion.ensureDeletableBy(entries, personOf(garden.editor))
    ).rejects.toBeInstanceOf(DomainForbiddenException);
  });

  it('deletes them, also when one is already gone', async () => {
    const [gone, kept, other] = [recorded(), recorded(), recorded()];
    await log.deleteOwned(gone.id, gone.userId);

    await completion.deleteAll([gone, kept]);

    expect(log.stored()).toEqual([other]);
  });
});
