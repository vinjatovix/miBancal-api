import { v7 as uuidv7 } from 'uuid';

import {
  type BedId,
  randomBedId
} from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import { CropGrowthStatus } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { PlantInstanceTransplanted } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/events/index.js';
import { AlignRemindersOnCropTransplantedConsumer } from '../../../../../../src/Contexts/Agro/Reminders/application/consumers/AlignRemindersOnCropTransplantedConsumer.js';
import { RemindersFollowCrops } from '../../../../../../src/Contexts/Agro/Reminders/application/services/RemindersFollowCrops.js';
import type { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import type { ReminderPrimitives } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/types/ReminderPrimitives.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import type { KafkaDomainEventEnvelope } from '../../../../../../src/Contexts/shared/application/consumers/index.js';
import { InvalidArgumentException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import type { ProcessedEventsRepository } from '../../../../../../src/Contexts/shared/domain/events/index.js';
import type { AppLogger } from '../../../../../../src/Contexts/shared/plugins/index.js';
import { UnitOfWorkMock } from '../../../../shared/__mocks__/UnitOfWorkMock.js';
import { PlantInstanceRepositoryMock } from '../../../PlantInstances/__mocks__/PlantInstanceRepositoryMock.js';
import { PlantInstanceMother } from '../../../PlantInstances/domain/mothers/PlantInstanceMother.js';
import { ReminderRepositoryMock } from '../../__mocks__/ReminderRepositoryMock.js';
import {
  ReminderMother,
  type ReminderOverrides
} from '../../domain/mothers/ReminderMother.js';

const CONSUMER_NAME = 'crop-transplanted-reminder-alignment';
const DAY = '2026-12-10';
const NOW = new Date('2026-12-10T10:15:31.000Z');

describe('AlignRemindersOnCropTransplantedConsumer', () => {
  const ownerId = randomUserId();
  const [oldBed, newBed, laterBed] = [
    randomBedId(),
    randomBedId(),
    randomBedId()
  ];
  const logger: AppLogger = {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn()
  };

  let reminders: ReminderRepositoryMock;
  let crops: PlantInstanceRepositoryMock;
  let unitOfWork: UnitOfWorkMock;
  let consumer: AlignRemindersOnCropTransplantedConsumer;

  beforeEach(() => {
    jest.clearAllMocks();
    reminders = new ReminderRepositoryMock();
    crops = new PlantInstanceRepositoryMock();
    unitOfWork = new UnitOfWorkMock();
    const processedEventsRepository: ProcessedEventsRepository = {
      claim: jest.fn().mockResolvedValue(undefined),
      has: jest.fn().mockResolvedValue(false),
      count: jest.fn().mockResolvedValue(0),
      claimAll: jest.fn(),
      hasAll: jest.fn(),
      findClaimed: jest.fn(),
      claimTtlSeconds: jest.fn()
    };
    consumer = new AlignRemindersOnCropTransplantedConsumer({
      processedEventsRepository,
      remindersFollowCrops: new RemindersFollowCrops({
        reminderRepository: reminders,
        plantInstanceRepository: crops
      }),
      unitOfWork,
      logger,
      clock: () => NOW
    });
  });

  const cropIn = (...beds: BedId[]): PlantInstance => {
    const crop = PlantInstanceMother.withTransplants(
      beds,
      beds.slice(1).map(() => DAY),
      { userId: ownerId, growthStatus: CropGrowthStatus.GROWING }
    );
    crops.addToStorage(crop);

    return crop;
  };

  const reminderFor = (
    held: readonly PlantInstance[],
    bedId: BedId = oldBed,
    overrides: ReminderOverrides = {}
  ): Reminder => {
    const reminder = ReminderMother.forCrops(
      bedId,
      held.map(({ id }) => id),
      { userId: ownerId, ...overrides }
    );
    reminders.addToStorage(reminder);

    return reminder;
  };

  const moveOf = (
    { id: plantInstanceId }: PlantInstance,
    payload: Record<string, unknown> = {}
  ): KafkaDomainEventEnvelope => {
    const event = new PlantInstanceTransplanted(
      {
        plantInstanceId,
        ownerId,
        fromBedId: oldBed,
        toBedId: newBed,
        transplantedAt: DAY,
        transplantedBy: 'gardener',
        toSeedbed: false
      },
      new Date('2026-12-10T10:15:30.000Z')
    );

    return {
      ...event.toPrimitives(),
      eventId: uuidv7(),
      payload: { ...event.payload, ...payload }
    };
  };

  const storedAs = ({ id }: Reminder): ReminderPrimitives | undefined =>
    reminders.getStored(id)?.toPrimitives();

  it('declares a stable name and handles only transplants', () => {
    expect(consumer.name).toBe(CONSUMER_NAME);
    expect([...consumer.eventNames]).toEqual(['plant-instance.transplanted']);
  });

  it('writes nothing and loads no set when the move took the reminders', async () => {
    const crop = cropIn(oldBed, newBed);
    reminderFor([crop, cropIn(oldBed, newBed)], newBed);

    await consumer.handle(moveOf(crop));

    reminders.assertUpdateNotCalled();
    expect(crops.ownedByIdsQueries).toHaveLength(1);
    expect(logger.info).toHaveBeenCalledWith(
      'Domain event applied',
      expect.objectContaining({ alignedReminders: 0 })
    );
  });

  it('takes a reminder left in the old bed to the new one, signed by the system', async () => {
    const crop = cropIn(oldBed, newBed);
    const reminder = reminderFor([crop]);

    await consumer.handle(moveOf(crop));

    expect(storedAs(reminder)).toMatchObject({
      bedId: newBed,
      status: 'pending',
      version: 1,
      metadata: { updatedBy: 'system', updatedAt: NOW }
    });
    expect(unitOfWork.runCount).toBe(1);
    expect(logger.info).toHaveBeenCalledWith(
      'Domain event applied',
      expect.objectContaining({ alignedReminders: 1 })
    );
  });

  it('separates the moved crop from those that stay', async () => {
    const [moved, stays] = [cropIn(oldBed, newBed), cropIn(oldBed)];
    const reminder = reminderFor([stays, moved]);

    await consumer.handle(moveOf(moved));

    expect(storedAs(reminder)?.plantInstanceIds).toEqual([stays.id]);
    const parts = (await reminders.findAllOwnedBy(ownerId)).filter(
      ({ id }) => id !== reminder.id
    );
    expect(parts.map((part) => part.toPrimitives())).toEqual([
      expect.objectContaining({ bedId: newBed, plantInstanceIds: [moved.id] })
    ]);
  });

  it('moves a due transplant and leaves it pending', async () => {
    const held = [cropIn(oldBed, newBed), cropIn(oldBed, newBed)];
    const reminder = reminderFor(held, oldBed, {
      type: 'transplant',
      scheduledDate: DAY
    });

    await consumer.handle(moveOf(held[0]!));

    expect(storedAs(reminder)).toMatchObject({
      bedId: newBed,
      status: 'pending'
    });
  });

  it('takes the reminder where the crop is now, also when it moved again', async () => {
    const crop = cropIn(oldBed, newBed, laterBed);
    const reminder = reminderFor([crop]);

    await consumer.handle(moveOf(crop));

    expect(storedAs(reminder)?.bedId).toBe(laterBed);
  });

  it('acknowledges a crop that is not stored', async () => {
    const unknown = PlantInstanceMother.create();
    const reminder = reminderFor([unknown]);

    await consumer.handle(moveOf(unknown));

    expect(storedAs(reminder)).toEqual(reminder.toPrimitives());
  });

  it('changes nothing the second time', async () => {
    const crop = cropIn(oldBed, newBed);
    const reminder = reminderFor([crop]);
    await consumer.handle(moveOf(crop));
    const afterTheFirst = storedAs(reminder);

    await consumer.handle(moveOf(crop));

    expect(storedAs(reminder)).toEqual(afterTheFirst);
  });

  it('rejects a payload without an owner', async () => {
    await expect(
      consumer.handle(moveOf(cropIn(oldBed, newBed), { ownerId: undefined }))
    ).rejects.toBeInstanceOf(InvalidArgumentException);
    expect(unitOfWork.runCount).toBe(0);
  });
});
