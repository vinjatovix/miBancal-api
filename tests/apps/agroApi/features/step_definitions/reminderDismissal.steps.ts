import { Given, Then, When } from '@cucumber/cucumber';
import { assert } from 'chai';
import type { Document } from 'mongodb';

import {
  CropEndReason,
  type CropEnding
} from '../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { MongoPlantInstanceRepository } from '../../../../../src/Contexts/Agro/PlantInstances/infrastructure/persistence/MongoPlantInstanceRepository.js';
import { plantInstancePersistenceMapper } from '../../../../../src/Contexts/Agro/PlantInstances/mappers/plantInstancePersistenceMapper.js';
import { DismissRemindersOnCropRemovedConsumer } from '../../../../../src/Contexts/Agro/Reminders/application/consumers/DismissRemindersOnCropRemovedConsumer.js';
import type { Reminder } from '../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import {
  REMINDER_TYPES,
  type ReminderType
} from '../../../../../src/Contexts/Agro/Reminders/domain/entities/types/ReminderType.js';
import { MongoReminderRepository } from '../../../../../src/Contexts/Agro/Reminders/infrastructure/persistence/MongoReminderRepository.js';
import { reminderPersistenceMapper } from '../../../../../src/Contexts/Agro/Reminders/mappers/reminderPersistenceMapper.js';
import {
  fromMongoId,
  toMongoId
} from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import { MongoOutboxRepository } from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoOutboxRepository.js';
import { MongoProcessedEventsRepository } from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoProcessedEventsRepository.js';
import { MongoUnitOfWork } from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoUnitOfWork.js';
import { buildLogger } from '../../../../../src/Contexts/shared/plugins/index.js';
import {
  ReminderMother,
  type ReminderOverrides
} from '../../../../Contexts/Agro/Reminders/domain/mothers/ReminderMother.js';
import { random } from '../../../../Contexts/shared/fixtures/random.js';
import {
  rawCollection,
  readStagedEnvelopes,
  seedCropInCurrentBed,
  storedBed,
  suite,
  type AgroWorld
} from './utils/index.js';

type Ownership = { userId: string; bedId: string };

const seededReminders = new WeakMap<AgroWorld, Map<string, Document>>();

const reminders = () => rawCollection('reminders');

const named = (world: AgroWorld, name: string): string => {
  const id = world.namedIds.get(name);
  assert.exists(id, `Nothing named ${name} was seeded`);

  return id;
};

const asReminderType = (value: string): ReminderType => {
  const type = REMINDER_TYPES.find((known) => known === value);
  assert.exists(type, `Unknown reminder type "${value}"`);

  return type;
};

const CROP_END_REASONS: readonly string[] = Object.values(CropEndReason);

const isCropEndReason = (value: string): value is CropEndReason =>
  CROP_END_REASONS.includes(value);

const asCropEnding = (value: string): CropEnding => {
  if (!isCropEndReason(value)) {
    assert.fail(`Unknown removal reason "${value}"`);
  }

  return value === CropEndReason.MISTAKE
    ? { reason: CropEndReason.MISTAKE }
    : { reason: value };
};

const storedCropOwnership = async (cropId: string): Promise<Ownership> => {
  const crop = await rawCollection('plant_instances').findOne({
    _id: toMongoId(cropId)
  });
  assert.exists(crop, `Crop ${cropId} is not stored`);

  return {
    userId: fromMongoId(crop.userId),
    bedId: fromMongoId(crop.bedId)
  };
};

const seedReminder = async (
  world: AgroWorld,
  reminder: Reminder
): Promise<void> => {
  await reminders().insertOne(
    reminderPersistenceMapper.toMongoDocument(reminder)
  );
  const stored = await reminders().findOne({ _id: toMongoId(reminder.id) });
  assert.exists(stored, `Reminder ${reminder.id} was not stored`);

  const seeded = seededReminders.get(world) ?? new Map<string, Document>();
  seeded.set(reminder.id, stored);
  seededReminders.set(world, seeded);
};

const seedForNamedCrop = async (
  world: AgroWorld,
  cropName: string,
  overrides: ReminderOverrides
): Promise<void> => {
  const plantInstanceId = named(world, cropName);
  const ownership = await storedCropOwnership(plantInstanceId);

  await seedReminder(
    world,
    ReminderMother.pendingForCrop({
      ...ownership,
      plantInstanceId,
      ...overrides
    })
  );
};

const plantInstanceRepository = (): MongoPlantInstanceRepository =>
  new MongoPlantInstanceRepository({
    db: suite().client.db(),
    plantInstancePersistenceMapper
  });

const buildReminderDismissalConsumer =
  (): DismissRemindersOnCropRemovedConsumer => {
    const db = suite().client.db();
    const logger = buildLogger('cucumberReminderDismissalConsumer');

    return new DismissRemindersOnCropRemovedConsumer({
      processedEventsRepository: new MongoProcessedEventsRepository({ db }),
      reminderRepository: new MongoReminderRepository({
        db,
        reminderPersistenceMapper
      }),
      unitOfWork: new MongoUnitOfWork({ DBClient: suite().client, logger }),
      logger,
      clock: suite().clock.now
    });
  };

const consumeStagedEvents = async (): Promise<void> => {
  const consumer = buildReminderDismissalConsumer();

  for (const envelope of await readStagedEnvelopes()) {
    await consumer.handle(envelope); // NOSONAR: staged events are replayed in occurrence order, as the worker receives them
  }
};

When('the reminders consumer processes staged events', consumeStagedEvents);

When(
  'the reminders consumer processes staged events again',
  consumeStagedEvents
);

Given(
  'the reminders consumer has processed staged events',
  consumeStagedEvents
);

Given(
  'a pending {word} reminder with id {string} exists for the crop {string}',
  async function (this: AgroWorld, type: string, id: string, cropName: string) {
    await seedForNamedCrop(this, cropName, { id, type: asReminderType(type) });
  }
);

Given(
  'a completed reminder with id {string} exists for the crop {string}',
  async function (this: AgroWorld, id: string, cropName: string) {
    await seedForNamedCrop(this, cropName, {
      id,
      status: 'completed',
      resolvedAt: ReminderMother.RESOLVED_AT
    });
  }
);

Given(
  'a dismissed reminder with id {string} and reason {string} exists for the crop {string}',
  async function (
    this: AgroWorld,
    id: string,
    reason: string,
    cropName: string
  ) {
    await seedForNamedCrop(this, cropName, {
      id,
      status: 'dismissed',
      resolvedAt: ReminderMother.RESOLVED_AT,
      dismissedReason: reason
    });
  }
);

Given(
  'a pending reminder with id {string} for the crop {string} was planned in bed {string}',
  async function (
    this: AgroWorld,
    id: string,
    cropName: string,
    bedName: string
  ) {
    await seedForNamedCrop(this, cropName, {
      id,
      bedId: named(this, bedName)
    });
  }
);

Given(
  'a pending {word} reminder with id {string} exists for the bed {string}',
  async function (this: AgroWorld, type: string, id: string, bedName: string) {
    const bedId = named(this, bedName);
    const bed = await storedBed(bedId);

    await seedReminder(
      this,
      ReminderMother.pendingForBed({
        id,
        userId: fromMongoId(bed.userId),
        bedId,
        type: asReminderType(type)
      })
    );
  }
);

Given(
  'a pending reminder with id {string} exists for the crop with id {string} of another user',
  async function (this: AgroWorld, id: string, plantInstanceId: string) {
    const ownership = await storedCropOwnership(plantInstanceId);
    assert.strictEqual(ownership.userId, suite().ids.anotherUser);

    await seedReminder(
      this,
      ReminderMother.pendingForCrop({ id, ...ownership, plantInstanceId })
    );
  }
);

Given(
  'a {word} crop {string} sown on {string} grows in bed {string} after a move from bed {string} on {string}',
  async function (
    this: AgroWorld,
    growthStatus: string,
    cropName: string,
    sownAt: string,
    bedName: string,
    previousBedName: string,
    transplantedAt: string
  ) {
    const from = await storedBed(named(this, previousBedName));
    const to = await storedBed(named(this, bedName));
    const cropId = random.uuid();
    this.bedId = named(this, bedName);

    await seedCropInCurrentBed(this, {
      _id: toMongoId(cropId),
      growthStatus,
      sownAt,
      transplantedAt,
      transplants: [
        {
          transplantedAt,
          fromBedId: from._id,
          ...(from.locationId !== undefined && {
            fromLocationId: from.locationId
          }),
          toBedId: to._id,
          ...(to.locationId !== undefined && { toLocationId: to.locationId })
        }
      ]
    });
    this.namedIds.set(cropName, cropId);
  }
);

Given(
  'the crop {string} was removed as {word} with its removal staged',
  async function (this: AgroWorld, cropName: string, reason: string) {
    const repository = plantInstanceRepository();
    const crop = await repository.findById(named(this, cropName));
    assert.exists(crop, `Crop ${cropName} is not stored`);

    const current = crop.toPrimitives();
    crop.markAsRemoved(asCropEnding(reason), 'gardener', suite().clock.now());
    await repository.updateWithDiff(current, crop.toPrimitives());
    await new MongoOutboxRepository({ db: suite().client.db() }).stage(
      crop.pullDomainEvents()
    );
  }
);

Then(
  'the stored reminder {string} should be unchanged since it was seeded',
  async function (this: AgroWorld, id: string) {
    const seeded = seededReminders.get(this)?.get(id);
    assert.exists(seeded, `Reminder ${id} was not seeded in this scenario`);

    const stored = await reminders().findOne({ _id: toMongoId(id) });

    assert.deepEqual(stored, seeded);
  }
);
