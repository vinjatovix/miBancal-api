import { randomPlantInstanceId } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import { releaseCropsBySystem } from '../../../../../../src/Contexts/Agro/Reminders/application/consumers/releaseCropsBySystem.js';
import type { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import {
  DomainConcurrentModificationException,
  DomainNotFoundException,
  DomainStaleVersionException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { ReminderRepositoryMock } from '../../__mocks__/ReminderRepositoryMock.js';
import { ReminderMother } from '../../domain/mothers/ReminderMother.js';

const AT = new Date('2026-12-09T10:15:31.000Z');

describe('releaseCropsBySystem', () => {
  let repository: ReminderRepositoryMock;
  const removed = randomPlantInstanceId();

  beforeEach(() => {
    repository = new ReminderRepositoryMock();
  });

  const stored = (...reminders: Reminder[]): Reminder[] => {
    for (const reminder of reminders) repository.addToStorage(reminder);

    return reminders;
  };

  const holding = (...others: string[]): Reminder =>
    ReminderMother.pendingForCrop({ plantInstanceIds: [removed, ...others] });

  it('counts the reminders it dismissed and the ones it shrank', async () => {
    const reminders = stored(
      holding(),
      holding(randomPlantInstanceId()),
      holding(randomPlantInstanceId()),
      ReminderMother.pendingForCrop()
    );

    const counts = await releaseCropsBySystem(
      reminders,
      [removed],
      'instanceRemoved',
      AT,
      repository
    );

    expect(counts).toEqual({ dismissed: 1, shrunk: 2 });
  });

  it('writes each dismissed reminder from its state before the release and syncs its version', async () => {
    const reminder = holding();
    stored(reminder);
    const before = reminder.toPrimitives();
    const write = jest.spyOn(repository, 'updateWithDiff');

    await releaseCropsBySystem(
      [reminder],
      [removed],
      'instanceRemoved',
      AT,
      repository
    );

    expect(write).toHaveBeenCalledTimes(1);
    expect(write).toHaveBeenCalledWith(
      before,
      expect.objectContaining({
        status: 'dismissed',
        resolutionCode: 'instanceRemoved',
        resolvedAt: AT
      })
    );
    expect(reminder.version).toBe(before.version + 1);
    expect(repository.getStored(reminder.id)?.toPrimitives()).toEqual(
      reminder.toPrimitives()
    );
  });

  it('writes each changed reminder from its state before the release and syncs its version', async () => {
    const other = randomPlantInstanceId();
    const reminder = holding(other);
    stored(reminder);
    const before = reminder.toPrimitives();
    const write = jest.spyOn(repository, 'updateWithDiff');

    await releaseCropsBySystem(
      [reminder],
      [removed],
      'bedRemoved',
      AT,
      repository
    );

    expect(write).toHaveBeenCalledTimes(1);
    expect(write).toHaveBeenCalledWith(
      before,
      expect.objectContaining({ plantInstanceIds: [other] })
    );
    expect(reminder.version).toBe(before.version + 1);
    expect(repository.getStored(reminder.id)?.toPrimitives()).toEqual(
      reminder.toPrimitives()
    );
  });

  it('writes nothing for reminders the release leaves untouched', async () => {
    const reminders = stored(
      ReminderMother.pendingForCrop(),
      ReminderMother.pendingForBed()
    );
    const write = jest.spyOn(repository, 'updateWithDiff');

    const counts = await releaseCropsBySystem(
      reminders,
      [removed],
      'instanceRemoved',
      AT,
      repository
    );

    expect(write).not.toHaveBeenCalled();
    expect(counts).toEqual({ dismissed: 0, shrunk: 0 });
  });

  it('turns a stale version into a concurrent modification to be retried', async () => {
    const reminders = stored(holding());
    jest
      .spyOn(repository, 'updateWithDiff')
      .mockRejectedValue(new DomainStaleVersionException());

    const release = releaseCropsBySystem(
      reminders,
      [removed],
      'instanceRemoved',
      AT,
      repository
    );

    await expect(release).rejects.toBeInstanceOf(
      DomainConcurrentModificationException
    );
  });

  it('lets any other failure through unchanged', async () => {
    const reminders = stored(holding());
    const failure = new DomainNotFoundException('Reminder not found');
    jest.spyOn(repository, 'updateWithDiff').mockRejectedValue(failure);

    const release = releaseCropsBySystem(
      reminders,
      [removed],
      'instanceRemoved',
      AT,
      repository
    );

    await expect(release).rejects.toBe(failure);
  });
});
