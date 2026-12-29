import { v7 as uuidv7 } from 'uuid';

import { CropEndReason } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { PlantInstanceRemoved } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/events/index.js';
import { DismissRemindersOnCropRemovedConsumer } from '../../../../../../src/Contexts/Agro/Reminders/application/consumers/DismissRemindersOnCropRemovedConsumer.js';
import type { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import type { KafkaDomainEventEnvelope } from '../../../../../../src/Contexts/shared/application/consumers/index.js';
import {
  DomainConcurrentModificationException,
  InvalidArgumentException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import type { ProcessedEventsRepository } from '../../../../../../src/Contexts/shared/domain/events/index.js';
import type { AppLogger } from '../../../../../../src/Contexts/shared/plugins/index.js';
import { UnitOfWorkMock } from '../../../../shared/__mocks__/UnitOfWorkMock.js';
import { random } from '../../../../shared/fixtures/random.js';
import { ReminderRepositoryMock } from '../../__mocks__/ReminderRepositoryMock.js';
import { ReminderMother } from '../../domain/mothers/ReminderMother.js';

const CONSUMER_NAME = 'crop-removed-reminder-dismissal';
const NOW = new Date('2026-12-08T10:15:31.000Z');

describe('DismissRemindersOnCropRemovedConsumer', () => {
  const claim = jest.fn<Promise<void>, [string, string, Date?]>();
  const has = jest.fn<Promise<boolean>, [string, string]>();
  const logger: AppLogger = {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn()
  };

  let reminderRepository: ReminderRepositoryMock;
  let unitOfWork: UnitOfWorkMock;
  let consumer: DismissRemindersOnCropRemovedConsumer;

  const ownerId = random.uuid();
  const plantInstanceId = random.uuid();

  beforeEach(() => {
    jest.clearAllMocks();
    claim.mockResolvedValue(undefined);
    has.mockResolvedValue(false);
    reminderRepository = new ReminderRepositoryMock();
    unitOfWork = new UnitOfWorkMock();

    const processedEventsRepository: ProcessedEventsRepository = {
      claim,
      has,
      count: jest.fn().mockResolvedValue(0),
      claimAll: jest.fn(),
      hasAll: jest.fn(),
      findClaimed: jest.fn(),
      claimTtlSeconds: jest.fn()
    };

    consumer = new DismissRemindersOnCropRemovedConsumer({
      processedEventsRepository,
      reminderRepository,
      unitOfWork,
      logger,
      clock: () => NOW
    });
  });

  const cropRemovedEnvelope = (
    payload: Record<string, unknown> = {}
  ): KafkaDomainEventEnvelope => {
    const event = new PlantInstanceRemoved(
      {
        plantInstanceId,
        ownerId,
        bedId: random.uuid(),
        reason: CropEndReason.HARVESTED,
        removedAt: '2026-12-08T10:15:30.000Z',
        removedBy: 'gardener'
      },
      new Date('2026-12-08T10:15:30.000Z')
    );

    return {
      ...event.toPrimitives(),
      eventId: uuidv7(),
      payload: { ...event.payload, ...payload }
    };
  };

  const pendingCropReminder = (others: string[] = []): Reminder => {
    const reminder = ReminderMother.pendingForCrop({
      userId: ownerId,
      plantInstanceIds: [plantInstanceId, ...others]
    });
    reminderRepository.addToStorage(reminder);

    return reminder;
  };

  it('declares a stable name and handles only crop removals', () => {
    expect(consumer.name).toBe(CONSUMER_NAME);
    expect([...consumer.eventNames]).toEqual(['plant-instance.removed']);
  });

  it('takes the removed crop out of a set that holds other crops, keeping it pending', async () => {
    const [first, second] = [random.uuid(), random.uuid()];
    const reminder = pendingCropReminder([first]);
    const seeded = ReminderMother.pendingForCrop({
      userId: ownerId,
      plantInstanceIds: [second, plantInstanceId]
    });
    reminderRepository.addToStorage(seeded);
    const before = reminder.toPrimitives();

    await consumer.handle(cropRemovedEnvelope());

    expect(reminderRepository.getStored(reminder.id)?.toPrimitives()).toEqual({
      ...before,
      plantInstanceIds: [first],
      version: before.version + 1,
      metadata: { ...before.metadata, updatedBy: 'system', updatedAt: NOW }
    });
    expect(
      reminderRepository.getStored(seeded.id)?.target.plantInstanceIds
    ).toEqual([second]);
  });

  it('dismisses every pending reminder whose set held only the removed crop, keeping it', async () => {
    const reminders = [pendingCropReminder(), pendingCropReminder()];

    await consumer.handle(cropRemovedEnvelope());

    reminderRepository.assertFindPendingForCropsHasBeenCalledWith(ownerId, [
      plantInstanceId
    ]);
    for (const before of reminders) {
      const seeded = before.toPrimitives();

      expect(reminderRepository.getStored(before.id)?.toPrimitives()).toEqual({
        ...seeded,
        status: 'dismissed',
        resolutionCode: 'instanceRemoved',
        resolvedAt: NOW,
        version: seeded.version + 1,
        metadata: { ...seeded.metadata, updatedBy: 'system', updatedAt: NOW }
      });
    }
  });

  it('writes each reminder once inside the claim unit and reports how many it dismissed and shrank', async () => {
    pendingCropReminder();
    pendingCropReminder([random.uuid()]);
    const dismiss = unitOfWork.trace(
      'dismiss',
      reminderRepository.updateWithDiff.bind(reminderRepository)
    );
    jest
      .spyOn(reminderRepository, 'updateWithDiff')
      .mockImplementation(dismiss);
    const envelope = cropRemovedEnvelope();

    await consumer.handle(envelope);

    expect(unitOfWork.tracedCalls).toEqual([
      { name: 'dismiss', insideUnit: true, unit: 1 },
      { name: 'dismiss', insideUnit: true, unit: 1 }
    ]);
    expect(unitOfWork.runCount).toBe(1);
    expect(claim).toHaveBeenCalledWith(CONSUMER_NAME, envelope.eventId);
    expect(logger.info).toHaveBeenCalledWith('Domain event applied', {
      dismissedReminders: 1,
      shrunkReminders: 1,
      eventId: envelope.eventId,
      eventName: envelope.eventName,
      aggregateId: envelope.aggregateId
    });
  });

  it('acknowledges a crop without pending reminders without writing anything', async () => {
    const write = jest.spyOn(reminderRepository, 'updateWithDiff');
    const envelope = cropRemovedEnvelope();

    await consumer.handle(envelope);

    expect(write).not.toHaveBeenCalled();
    expect(claim).toHaveBeenCalledWith(CONSUMER_NAME, envelope.eventId);
    expect(logger.info).toHaveBeenCalledWith(
      'Domain event applied',
      expect.objectContaining({ dismissedReminders: 0, shrunkReminders: 0 })
    );
  });

  it('does not apply an event it already processed', async () => {
    const reminder = pendingCropReminder();
    has.mockResolvedValue(true);

    await consumer.handle(cropRemovedEnvelope());

    expect(unitOfWork.runCount).toBe(0);
    expect(reminderRepository.getStored(reminder.id)?.status).toBe('pending');
  });

  it('leaves a concurrent change to be retried', async () => {
    pendingCropReminder();
    jest
      .spyOn(reminderRepository, 'updateWithDiff')
      .mockRejectedValue(new DomainConcurrentModificationException());

    await expect(consumer.handle(cropRemovedEnvelope())).rejects.toBeInstanceOf(
      DomainConcurrentModificationException
    );
  });

  it('dismisses the reminders of a removal that does not say who removed the crop', async () => {
    const reminder = pendingCropReminder();

    await consumer.handle(cropRemovedEnvelope({ removedBy: undefined }));

    expect(reminderRepository.getStored(reminder.id)?.status).toBe('dismissed');
  });

  it.each([
    ['without an owner', { ownerId: undefined }],
    ['with an owner that is not a UUID', { ownerId: 'nobody' }]
  ])(
    'rejects a payload %s with an invalid argument exception',
    async (_case, overrides) => {
      const reminder = pendingCropReminder();

      await expect(
        consumer.handle(cropRemovedEnvelope(overrides))
      ).rejects.toBeInstanceOf(InvalidArgumentException);

      expect(unitOfWork.runCount).toBe(0);
      expect(claim).not.toHaveBeenCalled();
      expect(reminderRepository.getStored(reminder.id)?.status).toBe('pending');
    }
  );
});
