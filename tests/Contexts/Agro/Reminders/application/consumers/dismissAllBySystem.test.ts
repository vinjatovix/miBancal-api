import { randomCultivationLogEntryId } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/CultivationLogEntryId.js';
import { dismissAllBySystem } from '../../../../../../src/Contexts/Agro/Reminders/application/consumers/dismissAllBySystem.js';
import type { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import {
  DomainConcurrentModificationException,
  DomainNotFoundException,
  DomainStaleVersionException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { ReminderRepositoryMock } from '../../__mocks__/ReminderRepositoryMock.js';
import { ReminderMother } from '../../domain/mothers/ReminderMother.js';

const AT = new Date('2026-12-08T10:15:31.000Z');

describe('dismissAllBySystem', () => {
  let repository: ReminderRepositoryMock;

  beforeEach(() => {
    repository = new ReminderRepositoryMock();
  });

  const stored = (...reminders: Reminder[]): Reminder[] => {
    for (const reminder of reminders) repository.addToStorage(reminder);

    return reminders;
  };

  it('dismisses every reminder on behalf of the system with the given code and instant', async () => {
    const reminders = stored(
      ReminderMother.pendingForBed(),
      ReminderMother.pendingForCrop()
    );
    const seeded = reminders.map((reminder) => reminder.toPrimitives());

    await dismissAllBySystem(reminders, 'bedRemoved', AT, repository);

    for (const before of seeded) {
      expect(repository.getStored(before.id)?.toPrimitives()).toEqual({
        ...before,
        status: 'dismissed',
        resolutionCode: 'bedRemoved',
        resolvedAt: AT,
        version: before.version + 1,
        metadata: { ...before.metadata, updatedBy: 'system', updatedAt: AT }
      });
    }
  });

  it('links them to an entry of the log only when one dismisses them', async () => {
    const entry = { id: randomCultivationLogEntryId(), recordedAt: AT };
    const [byEntry, byTheBed] = [
      ReminderMother.pendingForBed(),
      ReminderMother.pendingForBed()
    ];
    stored(byEntry, byTheBed);

    await dismissAllBySystem(
      [byEntry],
      'anomalyRecovered',
      AT,
      repository,
      entry
    );
    await dismissAllBySystem([byTheBed], 'bedRemoved', AT, repository);

    expect(repository.getStoredPrimitives(byEntry.id)).toHaveProperty(
      'resolvedByEntry',
      entry
    );
    expect(repository.getStoredPrimitives(byTheBed.id)).not.toHaveProperty(
      'resolvedByEntry'
    );
  });

  it('writes each reminder once, in order, from its state before the dismissal', async () => {
    const reminders = stored(
      ReminderMother.pendingForBed(),
      ReminderMother.pendingForBed()
    );
    const seeded = reminders.map((reminder) => reminder.toPrimitives());
    const write = jest.spyOn(repository, 'updateWithDiff');

    await dismissAllBySystem(reminders, 'bedEmptied', AT, repository);

    expect(write.mock.calls.map(([current]) => current)).toEqual(seeded);
    expect(write.mock.calls.map(([, updated]) => updated.status)).toEqual([
      'dismissed',
      'dismissed'
    ]);
  });

  it('returns how many reminders it wrote', async () => {
    const reminders = stored(
      ReminderMother.pendingForBed(),
      ReminderMother.pendingForBed(),
      ReminderMother.pendingForCrop()
    );

    const count = await dismissAllBySystem(
      reminders,
      'bedRemoved',
      AT,
      repository
    );

    expect(count).toBe(3);
  });

  it('writes nothing for an empty list', async () => {
    const write = jest.spyOn(repository, 'updateWithDiff');

    const count = await dismissAllBySystem([], 'bedRemoved', AT, repository);

    expect(count).toBe(0);
    expect(write).not.toHaveBeenCalled();
  });

  it('asks for a retry when a reminder changed after it was read', async () => {
    const reminders = stored(ReminderMother.pendingForBed());
    jest
      .spyOn(repository, 'updateWithDiff')
      .mockRejectedValue(new DomainStaleVersionException());

    await expect(
      dismissAllBySystem(reminders, 'bedRemoved', AT, repository)
    ).rejects.toBeInstanceOf(DomainConcurrentModificationException);
  });

  it.each([
    ['a concurrent change', new DomainConcurrentModificationException()],
    ['any other failure', new DomainNotFoundException('Reminder not found')]
  ])('lets %s through unchanged', async (_case, failure) => {
    const reminders = stored(ReminderMother.pendingForBed());
    jest.spyOn(repository, 'updateWithDiff').mockRejectedValue(failure);

    await expect(
      dismissAllBySystem(reminders, 'bedRemoved', AT, repository)
    ).rejects.toBe(failure);
  });
});
