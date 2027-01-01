import { v7 as uuidv7 } from 'uuid';

import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import { CropEndReason } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { PlantInstanceRemoved } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/events/index.js';
import { randomPlantInstanceId } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import type { PlantInstanceRepository } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/repositories/interfaces/PlantInstanceRepository.js';
import { DismissRemindersOnCropRemovedConsumer } from '../../../../../../src/Contexts/Agro/Reminders/application/consumers/DismissRemindersOnCropRemovedConsumer.js';
import type { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import { MongoReminderRepository } from '../../../../../../src/Contexts/Agro/Reminders/infrastructure/persistence/MongoReminderRepository.js';
import { reminderPersistenceMapper } from '../../../../../../src/Contexts/Agro/Reminders/mappers/reminderPersistenceMapper.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import type { KafkaDomainEventEnvelope } from '../../../../../../src/Contexts/shared/application/consumers/index.js';
import { MongoProcessedEventsRepository } from '../../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoProcessedEventsRepository.js';
import type { AppLogger } from '../../../../../../src/Contexts/shared/plugins/index.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { gardenAccessComponents } from '../../../LocationSharing/fixtures/gardenAccessComponents.js';
import { PlantInstanceMother } from '../../../PlantInstances/domain/mothers/PlantInstanceMother.js';
import { ReminderMother } from '../../domain/mothers/ReminderMother.js';

const silentLogger: AppLogger = {
  debug: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn()
};

const NOW = new Date('2026-12-08T10:15:31.000Z');

describe('Kept thinning reminders on MongoDB', () => {
  let context: DbTestContext;
  let plantInstanceRepository: PlantInstanceRepository;
  let reminderRepository: MongoReminderRepository;
  let consumer: DismissRemindersOnCropRemovedConsumer;

  const ownerId = randomUserId();
  const bedId = randomBedId();

  beforeAll(async () => {
    context = await createDbTestContext(gardenAccessComponents());
    const { db } = context;
    plantInstanceRepository = context.container.resolve(
      'plantInstanceRepository'
    );
    reminderRepository = new MongoReminderRepository({
      db,
      reminderPersistenceMapper
    });
    const processedEventsRepository = new MongoProcessedEventsRepository({
      db
    });
    const unitOfWork = context.container.resolve('unitOfWork');

    consumer = new DismissRemindersOnCropRemovedConsumer({
      processedEventsRepository,
      reminderRepository,
      plantInstanceRepository,
      unitOfWork,
      logger: silentLogger,
      clock: () => NOW
    });
  });

  beforeEach(async () => {
    await context.reset();
  });

  afterAll(async () => {
    await context.close();
  });

  const cropRemovedEnvelopeFor = (
    instanceId: string,
    reason: CropEndReason = CropEndReason.THINNED
  ): KafkaDomainEventEnvelope => {
    const event = new PlantInstanceRemoved(
      {
        plantInstanceId: instanceId,
        ownerId,
        bedId,
        reason,
        removedAt: '2026-12-08T10:15:30.000Z',
        removedBy: 'gardener'
      },
      new Date('2026-12-08T10:15:30.000Z')
    );

    return {
      ...event.toPrimitives(),
      eventId: uuidv7(),
      payload: { ...event.payload }
    };
  };

  const planThinningReminder = async (cropIds: string[]): Promise<Reminder> => {
    const reminder = ReminderMother.pendingForCrop({
      userId: ownerId,
      bedId,
      type: 'thinning',
      plantInstanceIds: cropIds
    });
    await reminderRepository.create(reminder);

    return reminder;
  };

  it('keeps all 5 crops pending across removal events in forward, reverse, and repeated orders', async () => {
    const cropIds = [
      randomPlantInstanceId(),
      randomPlantInstanceId(),
      randomPlantInstanceId(),
      randomPlantInstanceId(),
      randomPlantInstanceId()
    ];
    const removedAt = new Date('2026-12-08T10:00:00.000Z');
    const crops = cropIds.map((id) =>
      PlantInstanceMother.removedWith(CropEndReason.THINNED, '2026-12-08', {
        id,
        bedId,
        userId: ownerId,
        removedAt
      })
    );
    await plantInstanceRepository.saveMany(crops);
    const reminder = await planThinningReminder(cropIds);

    for (const id of cropIds) {
      await consumer.handle(cropRemovedEnvelopeFor(id));
    }
    await consumer.handle(cropRemovedEnvelopeFor(cropIds[0]!));
    for (const id of [...cropIds].reverse()) {
      await consumer.handle(cropRemovedEnvelopeFor(id));
    }

    const stored = await reminderRepository.findOfAnyOwnerById(reminder.id);
    expect(stored?.status).toBe('pending');
    expect(stored?.target.plantInstanceIds).toEqual(cropIds);
  });

  it('leaves the 2 active crops when 3 crops are removed', async () => {
    const c1 = randomPlantInstanceId();
    const c2 = randomPlantInstanceId();
    const c3 = randomPlantInstanceId();
    const c4 = randomPlantInstanceId();
    const c5 = randomPlantInstanceId();
    const removedAt = new Date('2026-12-08T10:00:00.000Z');
    const removedCrops = [c1, c2, c3].map((id) =>
      PlantInstanceMother.removedWith(CropEndReason.THINNED, '2026-12-08', {
        id,
        bedId,
        userId: ownerId,
        removedAt
      })
    );
    const activeCrops = [c4, c5].map((id) =>
      PlantInstanceMother.create({
        id,
        bedId,
        userId: ownerId
      })
    );
    await plantInstanceRepository.saveMany([...removedCrops, ...activeCrops]);
    const reminder = await planThinningReminder([c1, c2, c3, c4, c5]);

    await consumer.handle(cropRemovedEnvelopeFor(c1));
    await consumer.handle(cropRemovedEnvelopeFor(c2));
    await consumer.handle(cropRemovedEnvelopeFor(c3));

    const stored = await reminderRepository.findOfAnyOwnerById(reminder.id);
    expect(stored?.status).toBe('pending');
    expect(stored?.target.plantInstanceIds).toEqual([c4, c5]);
  });

  it('leaves the 3 thinned crops when 2 crops died earlier even when earlier events arrive last', async () => {
    const c1 = randomPlantInstanceId();
    const c2 = randomPlantInstanceId();
    const c3 = randomPlantInstanceId();
    const c4 = randomPlantInstanceId();
    const c5 = randomPlantInstanceId();
    const deadTime = new Date('2026-12-08T10:00:00.000Z');
    const thinnedTime = new Date('2026-12-08T11:00:00.000Z');
    const deadCrops = [c1, c2].map((id) =>
      PlantInstanceMother.removedWith(CropEndReason.DEAD, '2026-12-08', {
        id,
        bedId,
        userId: ownerId,
        removedAt: deadTime
      })
    );
    const thinnedCrops = [c3, c4, c5].map((id) =>
      PlantInstanceMother.removedWith(CropEndReason.THINNED, '2026-12-08', {
        id,
        bedId,
        userId: ownerId,
        removedAt: thinnedTime
      })
    );
    await plantInstanceRepository.saveMany([...deadCrops, ...thinnedCrops]);
    const reminder = await planThinningReminder([c1, c2, c3, c4, c5]);

    await consumer.handle(cropRemovedEnvelopeFor(c3));
    await consumer.handle(cropRemovedEnvelopeFor(c1, CropEndReason.DEAD));

    const stored = await reminderRepository.findOfAnyOwnerById(reminder.id);
    expect(stored?.status).toBe('pending');
    expect(stored?.target.plantInstanceIds).toEqual([c3, c4, c5]);
  });

  it('dismisses the reminder when all crops died', async () => {
    const cropIds = [
      randomPlantInstanceId(),
      randomPlantInstanceId(),
      randomPlantInstanceId(),
      randomPlantInstanceId(),
      randomPlantInstanceId()
    ];
    const deadTime = new Date('2026-12-08T10:00:00.000Z');
    const deadCrops = cropIds.map((id) =>
      PlantInstanceMother.removedWith(CropEndReason.DEAD, '2026-12-08', {
        id,
        bedId,
        userId: ownerId,
        removedAt: deadTime
      })
    );
    await plantInstanceRepository.saveMany(deadCrops);
    const reminder = await planThinningReminder(cropIds);

    await consumer.handle(
      cropRemovedEnvelopeFor(cropIds[0]!, CropEndReason.DEAD)
    );

    const stored = await reminderRepository.findOfAnyOwnerById(reminder.id);
    expect(stored?.status).toBe('dismissed');
    expect(stored?.resolutionCode).toBe('instanceRemoved');
  });
});
