import { v7 as uuidv7 } from 'uuid';

import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import { BedDeleted } from '../../../../../../src/Contexts/Agro/Beds/domain/events/index.js';
import { CropEndReason } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/CropEndReason.js';
import {
  createPlantInstanceId,
  type PlantInstanceId,
  randomPlantInstanceId
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import { DismissRemindersOnBedDeletedConsumer } from '../../../../../../src/Contexts/Agro/Reminders/application/consumers/DismissRemindersOnBedDeletedConsumer.js';
import type { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import type { KafkaDomainEventEnvelope } from '../../../../../../src/Contexts/shared/application/consumers/index.js';
import {
  DomainConcurrentModificationException,
  InvalidArgumentException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import type { ProcessedEventsRepository } from '../../../../../../src/Contexts/shared/domain/events/index.js';
import type { AppLogger } from '../../../../../../src/Contexts/shared/plugins/index.js';
import { UnitOfWorkMock } from '../../../../shared/__mocks__/UnitOfWorkMock.js';
import { PlantInstanceRepositoryMock } from '../../../PlantInstances/__mocks__/PlantInstanceRepositoryMock.js';
import { PlantInstanceMother } from '../../../PlantInstances/domain/mothers/PlantInstanceMother.js';
import { ReminderRepositoryMock } from '../../__mocks__/ReminderRepositoryMock.js';
import { ReminderMother } from '../../domain/mothers/ReminderMother.js';

const CONSUMER_NAME = 'bed-deleted-reminder-dismissal';
const DELETED_AT = new Date('2026-12-08T10:15:30.000Z');
const NOW = new Date('2026-12-08T10:15:31.000Z');

describe('DismissRemindersOnBedDeletedConsumer', () => {
  const claim = jest.fn<Promise<void>, [string, string, Date?]>();
  const has = jest.fn<Promise<boolean>, [string, string]>();
  const logger: AppLogger = {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn()
  };

  let reminderRepository: ReminderRepositoryMock;
  let plantInstanceRepository: PlantInstanceRepositoryMock;
  let unitOfWork: UnitOfWorkMock;
  let consumer: DismissRemindersOnBedDeletedConsumer;

  const ownerId = randomUserId();
  const bedId = randomBedId();

  beforeEach(() => {
    jest.clearAllMocks();
    claim.mockResolvedValue(undefined);
    has.mockResolvedValue(false);
    reminderRepository = new ReminderRepositoryMock();
    plantInstanceRepository = new PlantInstanceRepositoryMock();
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

    consumer = new DismissRemindersOnBedDeletedConsumer({
      processedEventsRepository,
      reminderRepository,
      plantInstanceRepository,
      unitOfWork,
      logger,
      clock: () => NOW
    });
  });

  const bedDeletedEnvelope = (
    payload: Record<string, unknown> = {}
  ): KafkaDomainEventEnvelope => {
    const event = new BedDeleted({
      bedId,
      ownerId,
      deletedBy: 'gardener',
      occurredAt: DELETED_AT.toISOString()
    });

    return {
      ...event.toPrimitives(),
      eventId: uuidv7(),
      payload: { ...event.payload, ...payload }
    };
  };

  const stored = <T extends Reminder>(reminder: T): T => {
    reminderRepository.addToStorage(reminder);

    return reminder;
  };

  const cropStillInTheBed = (): PlantInstanceId => {
    const crop = PlantInstanceMother.create({ userId: ownerId, bedId });
    plantInstanceRepository.addToStorage(crop);

    return createPlantInstanceId(crop.id);
  };

  const cropRemovedBefore = (
    endReason = CropEndReason.THINNED
  ): PlantInstanceId => {
    const crop = PlantInstanceMother.removedWith(endReason, undefined, {
      userId: ownerId,
      bedId,
      removedAt: new Date('2026-12-08T09:00:00.000Z')
    });
    plantInstanceRepository.addToStorage(crop);

    return createPlantInstanceId(crop.id);
  };

  const cropRemovedWithTheBed = (): PlantInstanceId => {
    const crop = PlantInstanceMother.legacyRemoved({
      userId: ownerId,
      bedId,
      removedAt: DELETED_AT
    });
    plantInstanceRepository.addToStorage(crop);

    return createPlantInstanceId(crop.id);
  };

  const expectDismissedAsBedRemoved = (before: Reminder): void => {
    const seeded = before.toPrimitives();

    expect(reminderRepository.getStored(before.id)?.toPrimitives()).toEqual({
      ...seeded,
      status: 'dismissed',
      resolutionCode: 'bedRemoved',
      resolvedAt: NOW,
      version: seeded.version + 1,
      metadata: { ...seeded.metadata, updatedBy: 'system', updatedAt: NOW }
    });
  };

  it('declares a stable name and handles only bed deletions', () => {
    expect(consumer.name).toBe(CONSUMER_NAME);
    expect([...consumer.eventNames]).toEqual(['bed.deleted']);
  });

  it('dismisses the pending bed reminders of the deleted bed on behalf of the system', async () => {
    const reminders = [
      stored(ReminderMother.forBed(bedId, { userId: ownerId })),
      stored(
        ReminderMother.forBed(bedId, { userId: ownerId, type: 'rotation' })
      )
    ];

    await consumer.handle(bedDeletedEnvelope());

    for (const reminder of reminders) expectDismissedAsBedRemoved(reminder);
  });

  it('dismisses the pending reminders of every crop that went away with the bed, wherever they were planned', async () => {
    const stillGrowing = cropStillInTheBed();
    const alreadyRetired = cropRemovedWithTheBed();
    const reminders = [
      stored(ReminderMother.forCrop(bedId, stillGrowing, { userId: ownerId })),
      stored(
        ReminderMother.forCrop(randomBedId(), alreadyRetired, {
          userId: ownerId
        })
      )
    ];

    await consumer.handle(bedDeletedEnvelope());

    for (const reminder of reminders) expectDismissedAsBedRemoved(reminder);
  });

  it('dismisses a set whose crops all went away with the bed, keeping the set as it was', async () => {
    const crops = [cropStillInTheBed(), cropRemovedWithTheBed()];
    const reminder = stored(
      ReminderMother.forCrops(bedId, crops, { userId: ownerId })
    );

    await consumer.handle(bedDeletedEnvelope());

    expectDismissedAsBedRemoved(reminder);
    expect(
      reminderRepository.getStored(reminder.id)?.target.plantInstanceIds
    ).toEqual(crops);
  });

  it('shrinks a set to the crops moved to another bed before the deletion', async () => {
    const retired = cropStillInTheBed();
    const moved = randomPlantInstanceId();
    const reminder = stored(
      ReminderMother.forCrops(bedId, [retired, moved], { userId: ownerId })
    );
    const seeded = reminder.toPrimitives();

    await consumer.handle(bedDeletedEnvelope());

    expect(reminderRepository.getStored(reminder.id)?.toPrimitives()).toEqual({
      ...seeded,
      plantInstanceIds: [moved],
      version: seeded.version + 1,
      metadata: { ...seeded.metadata, updatedBy: 'system', updatedAt: NOW }
    });
  });

  it('asks for the crops that went away with the bed at the deletion instant, then for their reminders', async () => {
    const first = cropStillInTheBed();
    const second = cropRemovedWithTheBed();

    await consumer.handle(bedDeletedEnvelope());

    reminderRepository.assertFindPendingForBedHasBeenCalledWith(ownerId, bedId);
    plantInstanceRepository.assertFindIdsRetiredWithBedHasBeenCalledWith(
      bedId,
      ownerId,
      DELETED_AT
    );
    reminderRepository.assertFindPendingForCropsHasBeenCalledWith(ownerId, [
      first,
      second
    ]);
  });

  it('does not look for crop reminders when no crop went away with the bed', async () => {
    await consumer.handle(bedDeletedEnvelope());

    reminderRepository.assertFindPendingForCropsNotCalled();
  });

  it('writes each reminder once inside the claim unit and reports what it dismissed and shrank', async () => {
    const crop = cropStillInTheBed();
    stored(ReminderMother.forBed(bedId, { userId: ownerId }));
    stored(ReminderMother.forCrop(bedId, crop, { userId: ownerId }));
    stored(
      ReminderMother.forCrops(bedId, [crop, randomPlantInstanceId()], {
        userId: ownerId
      })
    );
    const dismiss = unitOfWork.trace(
      'dismiss',
      reminderRepository.updateWithDiff.bind(reminderRepository)
    );
    jest
      .spyOn(reminderRepository, 'updateWithDiff')
      .mockImplementation(dismiss);
    const envelope = bedDeletedEnvelope();

    await consumer.handle(envelope);

    expect(unitOfWork.tracedCalls).toEqual([
      { name: 'dismiss', insideUnit: true, unit: 1 },
      { name: 'dismiss', insideUnit: true, unit: 1 },
      { name: 'dismiss', insideUnit: true, unit: 1 }
    ]);
    expect(unitOfWork.runCount).toBe(1);
    expect(claim).toHaveBeenCalledWith(CONSUMER_NAME, envelope.eventId);
    expect(logger.info).toHaveBeenCalledWith('Domain event applied', {
      dismissedReminders: 2,
      shrunkReminders: 1,
      retiredCrops: 1,
      eventId: envelope.eventId,
      eventName: envelope.eventName,
      aggregateId: envelope.aggregateId
    });
  });

  it('acknowledges a bed without pending reminders without writing anything', async () => {
    const write = jest.spyOn(reminderRepository, 'updateWithDiff');
    const envelope = bedDeletedEnvelope();

    await consumer.handle(envelope);

    expect(write).not.toHaveBeenCalled();
    expect(claim).toHaveBeenCalledWith(CONSUMER_NAME, envelope.eventId);
    expect(logger.info).toHaveBeenCalledWith(
      'Domain event applied',
      expect.objectContaining({
        dismissedReminders: 0,
        shrunkReminders: 0,
        retiredCrops: 0
      })
    );
  });

  it('leaves resolved reminders of the bed and its crops as they are', async () => {
    const crop = cropStillInTheBed();
    const completed = stored(
      ReminderMother.completed({ userId: ownerId, bedId })
    );
    const dismissed = stored(
      ReminderMother.dismissedWithReason('Too much rain', {
        userId: ownerId,
        bedId
      })
    );
    const write = jest.spyOn(reminderRepository, 'updateWithDiff');
    stored(ReminderMother.forCrop(bedId, crop, { userId: ownerId }));

    await consumer.handle(bedDeletedEnvelope());

    expect(write).toHaveBeenCalledTimes(1);
    expect(reminderRepository.getStored(completed.id)?.toPrimitives()).toEqual(
      completed.toPrimitives()
    );
    expect(reminderRepository.getStored(dismissed.id)?.toPrimitives()).toEqual(
      dismissed.toPrimitives()
    );
  });

  it("leaves another gardener's reminders and another bed's reminders alone", async () => {
    const otherGardener = stored(
      ReminderMother.forBed(bedId, { userId: randomUserId() })
    );
    const otherBed = stored(
      ReminderMother.forBed(randomBedId(), { userId: ownerId })
    );

    await consumer.handle(bedDeletedEnvelope());

    expect(reminderRepository.getStored(otherGardener.id)?.status).toBe(
      'pending'
    );
    expect(reminderRepository.getStored(otherBed.id)?.status).toBe('pending');
  });

  it('does not apply an event it already processed', async () => {
    const reminder = stored(ReminderMother.forBed(bedId, { userId: ownerId }));
    has.mockResolvedValue(true);

    await consumer.handle(bedDeletedEnvelope());

    expect(unitOfWork.runCount).toBe(0);
    expect(reminderRepository.getStored(reminder.id)?.status).toBe('pending');
  });

  it('leaves a concurrent change to be retried', async () => {
    stored(ReminderMother.forBed(bedId, { userId: ownerId }));
    jest
      .spyOn(reminderRepository, 'updateWithDiff')
      .mockRejectedValue(new DomainConcurrentModificationException());

    await expect(consumer.handle(bedDeletedEnvelope())).rejects.toBeInstanceOf(
      DomainConcurrentModificationException
    );
  });

  it('dismisses a kept thinning whose crops were all removed before with bedRemoved when the bed is deleted', async () => {
    const cropA = cropRemovedBefore();
    const cropB = cropRemovedBefore();
    const reminder = stored(
      ReminderMother.forCrops(bedId, [cropA, cropB], {
        userId: ownerId,
        type: 'thinning'
      })
    );

    await consumer.handle(bedDeletedEnvelope());

    expectDismissedAsBedRemoved(reminder);
  });

  it('dismisses a kept thinning that also names a dead crop when the bed is deleted', async () => {
    const reminder = stored(
      ReminderMother.forCrops(
        bedId,
        [cropRemovedBefore(), cropRemovedBefore(CropEndReason.DEAD)],
        { userId: ownerId, type: 'thinning' }
      )
    );

    await consumer.handle(bedDeletedEnvelope());

    expectDismissedAsBedRemoved(reminder);
  });

  it('leaves a reminder whose crops were removed before for another reason to the event of their removal', async () => {
    const reminder = stored(
      ReminderMother.forCrops(
        bedId,
        [cropRemovedBefore(CropEndReason.HARVESTED)],
        { userId: ownerId }
      )
    );

    await consumer.handle(bedDeletedEnvelope());

    expect(reminderRepository.getStored(reminder.id)?.status).toBe('pending');
  });

  it('dismisses a kept thinning whose kind was changed when its bed is deleted', async () => {
    const crop = cropRemovedBefore();
    const reminder = stored(
      ReminderMother.forCrops(bedId, [crop], {
        userId: ownerId,
        type: 'weeding'
      })
    );

    await consumer.handle(bedDeletedEnvelope());

    expectDismissedAsBedRemoved(reminder);
  });

  it('leaves a reminder that still holds an active crop alone when the bed is deleted', async () => {
    const removedCrop = cropRemovedBefore();
    const activeCrop = PlantInstanceMother.create({
      userId: ownerId,
      bedId: randomBedId()
    });
    plantInstanceRepository.addToStorage(activeCrop);
    const reminder = stored(
      ReminderMother.forCrops(
        bedId,
        [removedCrop, createPlantInstanceId(activeCrop.id)],
        { userId: ownerId, type: 'thinning' }
      )
    );

    await consumer.handle(bedDeletedEnvelope());

    expect(reminderRepository.getStored(reminder.id)?.status).toBe('pending');
  });

  it.each([
    ['without an owner', { ownerId: undefined }],
    ['with an owner that is not a UUID', { ownerId: 'nobody' }]
  ])(
    'rejects a payload %s with an invalid argument exception',
    async (_case, overrides) => {
      const reminder = stored(
        ReminderMother.forBed(bedId, { userId: ownerId })
      );

      await expect(
        consumer.handle(bedDeletedEnvelope(overrides))
      ).rejects.toBeInstanceOf(InvalidArgumentException);

      expect(unitOfWork.runCount).toBe(0);
      expect(claim).not.toHaveBeenCalled();
      expect(reminderRepository.getStored(reminder.id)?.status).toBe('pending');
    }
  );
});
