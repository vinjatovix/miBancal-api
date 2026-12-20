import { completeAllBySystem } from '../../../../../../src/Contexts/Agro/Reminders/application/consumers/completeAllBySystem.js';
import type { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import {
  DomainConcurrentModificationException,
  DomainNotFoundException,
  DomainStaleVersionException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { ReminderRepositoryMock } from '../../__mocks__/ReminderRepositoryMock.js';
import { ReminderMother } from '../../domain/mothers/ReminderMother.js';

const AT = new Date('2026-12-10T18:21:00.000Z');

describe('completeAllBySystem', () => {
  let repository: ReminderRepositoryMock;

  beforeEach(() => {
    repository = new ReminderRepositoryMock();
  });

  const stored = (...reminders: Reminder[]): Reminder[] => {
    for (const reminder of reminders) repository.addToStorage(reminder);

    return reminders;
  };

  it('completes every reminder on behalf of the system because the work was logged, and counts them', async () => {
    const reminders = stored(
      ReminderMother.pendingForBed(),
      ReminderMother.pendingForCrop()
    );
    const seeded = reminders.map((reminder) => reminder.toPrimitives());

    const count = await completeAllBySystem(reminders, AT, repository);

    expect(count).toBe(2);
    for (const before of seeded) {
      expect(repository.getStored(before.id)?.toPrimitives()).toEqual({
        ...before,
        status: 'completed',
        resolutionCode: 'actionLogged',
        resolvedAt: AT,
        version: before.version + 1,
        metadata: { ...before.metadata, updatedBy: 'system', updatedAt: AT }
      });
    }
  });

  it('writes nothing for an empty list', async () => {
    const write = jest.spyOn(repository, 'updateWithDiff');

    expect(await completeAllBySystem([], AT, repository)).toBe(0);
    expect(write).not.toHaveBeenCalled();
  });

  it('asks for a retry when a reminder changed after it was read', async () => {
    const reminders = stored(ReminderMother.pendingForBed());
    jest
      .spyOn(repository, 'updateWithDiff')
      .mockRejectedValue(new DomainStaleVersionException());

    await expect(
      completeAllBySystem(reminders, AT, repository)
    ).rejects.toBeInstanceOf(DomainConcurrentModificationException);
  });

  it('lets any other failure through unchanged', async () => {
    const reminders = stored(ReminderMother.pendingForBed());
    const failure = new DomainNotFoundException('Reminder not found');
    jest.spyOn(repository, 'updateWithDiff').mockRejectedValue(failure);

    await expect(completeAllBySystem(reminders, AT, repository)).rejects.toBe(
      failure
    );
  });
});
