import { Given, Then, When } from '@cucumber/cucumber';
import { assert } from 'chai';
import type { Document } from 'mongodb';

import { MongoBedRepository } from '../../../../../src/Contexts/Agro/Beds/infrastructure/persistence/MongoBedRepository.js';
import { bedDomainMapper } from '../../../../../src/Contexts/Agro/Beds/mappers/bedDomainMapper.js';
import { bedPersistenceMapper } from '../../../../../src/Contexts/Agro/Beds/mappers/bedPersistenceMapper.js';
import {
  CropEndReason,
  type CropEnding
} from '../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { MongoPlantInstanceRepository } from '../../../../../src/Contexts/Agro/PlantInstances/infrastructure/persistence/MongoPlantInstanceRepository.js';
import { plantInstancePersistenceMapper } from '../../../../../src/Contexts/Agro/PlantInstances/mappers/plantInstancePersistenceMapper.js';
import { DismissRemindersOnBedDeletedConsumer } from '../../../../../src/Contexts/Agro/Reminders/application/consumers/DismissRemindersOnBedDeletedConsumer.js';
import { DismissRemindersOnBedEmptiedConsumer } from '../../../../../src/Contexts/Agro/Reminders/application/consumers/DismissRemindersOnBedEmptiedConsumer.js';
import { DismissRemindersOnCropRemovedConsumer } from '../../../../../src/Contexts/Agro/Reminders/application/consumers/DismissRemindersOnCropRemovedConsumer.js';
import type { Reminder } from '../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import {
  REMINDER_TYPES,
  type ReminderType
} from '../../../../../src/Contexts/Agro/Reminders/domain/entities/types/ReminderType.js';
import {
  DISMISSAL_CODES,
  type DismissalCode
} from '../../../../../src/Contexts/Agro/Reminders/domain/entities/types/ResolutionCode.js';
import { MongoReminderRepository } from '../../../../../src/Contexts/Agro/Reminders/infrastructure/persistence/MongoReminderRepository.js';
import { reminderPersistenceMapper } from '../../../../../src/Contexts/Agro/Reminders/mappers/reminderPersistenceMapper.js';
import type { DomainEventConsumer } from '../../../../../src/Contexts/shared/application/consumers/index.js';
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
  cropIdsOf,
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

const seedForNamedCrops = async (
  world: AgroWorld,
  crops: string,
  overrides: ReminderOverrides
): Promise<void> => {
  const plantInstanceIds = cropIdsOf(world, crops);
  const [first] = plantInstanceIds;
  assert.exists(first, 'A crop reminder needs at least one crop');
  const ownership = await storedCropOwnership(first);

  await seedReminder(
    world,
    ReminderMother.pendingForCrop({
      ...ownership,
      plantInstanceIds,
      ...overrides
    })
  );
};

// A fixed seed keeps a failing order reproducible while still mixing the
// events away from the order they were staged in.
const shuffled = <T>(items: readonly T[]): T[] => {
  const result = [...items];
  let seed = 0x2f_6b_1d_3a;
  const next = (): number => {
    seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
    return seed / 2_147_483_648;
  };

  for (let index = result.length - 1; index > 0; index--) {
    const swap = Math.floor(next() * (index + 1));
    [result[index], result[swap]] = [result[swap] as T, result[index] as T];
  }

  return result;
};

const asDismissalCode = (value: string): DismissalCode => {
  const code = DISMISSAL_CODES.find((known) => known === value);
  assert.exists(code, `Unknown dismissal code "${value}"`);

  return code;
};

const bedRepository = (): MongoBedRepository =>
  new MongoBedRepository({
    db: suite().client.db(),
    bedPersistenceMapper
  });

const outbox = (): MongoOutboxRepository =>
  new MongoOutboxRepository({ db: suite().client.db() });

const plantInstanceRepository = (): MongoPlantInstanceRepository =>
  new MongoPlantInstanceRepository({
    db: suite().client.db(),
    plantInstancePersistenceMapper
  });

const buildReminderConsumers = (): DomainEventConsumer[] => {
  const db = suite().client.db();
  const logger = buildLogger('cucumberReminderDismissalConsumer');
  const shared = {
    processedEventsRepository: new MongoProcessedEventsRepository({ db }),
    reminderRepository: new MongoReminderRepository({
      db,
      reminderPersistenceMapper
    }),
    unitOfWork: new MongoUnitOfWork({ DBClient: suite().client, logger }),
    logger,
    clock: suite().clock.now
  };

  return [
    new DismissRemindersOnCropRemovedConsumer(shared),
    new DismissRemindersOnBedDeletedConsumer({
      ...shared,
      plantInstanceRepository: plantInstanceRepository()
    }),
    new DismissRemindersOnBedEmptiedConsumer({
      ...shared,
      bedRepository: bedRepository(),
      plantInstanceRepository: plantInstanceRepository()
    })
  ];
};

const consumeEnvelopes = async (
  envelopes: Awaited<ReturnType<typeof readStagedEnvelopes>>
): Promise<void> => {
  const consumers = buildReminderConsumers();

  for (const envelope of envelopes) {
    for (const consumer of consumers) {
      await consumer.handle(envelope); // NOSONAR: staged events are replayed one at a time, as the worker receives them
    }
  }
};

const consumeStagedEvents = async (): Promise<void> =>
  consumeEnvelopes(await readStagedEnvelopes());

When('the reminders consumer processes staged events', consumeStagedEvents);

When(
  'the reminders consumer processes staged events in shuffled order',
  async function () {
    await consumeEnvelopes(shuffled(await readStagedEnvelopes()));
  }
);

When(
  'the reminders consumer processes staged events again',
  consumeStagedEvents
);

Given(
  'the reminders consumer has processed staged events',
  consumeStagedEvents
);

Given(
  'a pending {word} reminder with id {string} exists for the crops {string}',
  async function (this: AgroWorld, type: string, id: string, crops: string) {
    await seedForNamedCrops(this, crops, { id, type: asReminderType(type) });
  }
);

Given(
  'a pending reminder with id {string} for the crops {string} was planned in bed {string}',
  async function (this: AgroWorld, id: string, crops: string, bedName: string) {
    await seedForNamedCrops(this, crops, { id, bedId: named(this, bedName) });
  }
);

Given(
  'a pending {word} reminder with id {string} exists for the crop {string}',
  async function (this: AgroWorld, type: string, id: string, cropName: string) {
    await seedForNamedCrops(this, cropName, { id, type: asReminderType(type) });
  }
);

Given(
  'a completed reminder with id {string} exists for the crop {string}',
  async function (this: AgroWorld, id: string, cropName: string) {
    await seedForNamedCrops(this, cropName, {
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
    await seedForNamedCrops(this, cropName, {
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
    await seedForNamedCrops(this, cropName, {
      id,
      bedId: named(this, bedName)
    });
  }
);

const seedForNamedBed = async (
  world: AgroWorld,
  bedName: string,
  overrides: ReminderOverrides
): Promise<void> => {
  const bedId = named(world, bedName);
  const bed = await storedBed(bedId);

  await seedReminder(
    world,
    ReminderMother.pendingForBed({
      userId: fromMongoId(bed.userId),
      bedId,
      ...overrides
    })
  );
};

Given(
  'a pending {word} reminder with id {string} exists for the bed {string}',
  async function (this: AgroWorld, type: string, id: string, bedName: string) {
    await seedForNamedBed(this, bedName, { id, type: asReminderType(type) });
  }
);

Given(
  'a completed reminder with id {string} exists for the bed {string}',
  async function (this: AgroWorld, id: string, bedName: string) {
    await seedForNamedBed(this, bedName, {
      id,
      status: 'completed',
      resolvedAt: ReminderMother.RESOLVED_AT
    });
  }
);

Given(
  'a dismissed reminder with id {string} and reason {string} exists for the bed {string}',
  async function (
    this: AgroWorld,
    id: string,
    reason: string,
    bedName: string
  ) {
    await seedForNamedBed(this, bedName, {
      id,
      status: 'dismissed',
      resolvedAt: ReminderMother.RESOLVED_AT,
      dismissedReason: reason
    });
  }
);

Given(
  'a pending reminder with id {string} exists for the crop with id {string} of another user',
  async function (this: AgroWorld, id: string, plantInstanceId: string) {
    const ownership = await storedCropOwnership(plantInstanceId);
    assert.strictEqual(ownership.userId, suite().ids.anotherUser);

    await seedReminder(
      this,
      ReminderMother.pendingForCrop({
        id,
        ...ownership,
        plantInstanceIds: [plantInstanceId]
      })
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
    await outbox().stage(crop.pullDomainEvents());
  }
);

Given(
  'a reminder with id {string} for the bed {string} was dismissed by the system as {word}',
  async function (this: AgroWorld, id: string, bedName: string, code: string) {
    const bedId = named(this, bedName);
    const bed = await storedBed(bedId);
    const reminder = ReminderMother.pendingForBed({
      id,
      userId: fromMongoId(bed.userId),
      bedId
    });
    reminder.dismissBySystem(asDismissalCode(code), ReminderMother.SYSTEM_AT);

    await seedReminder(this, reminder);
  }
);

Given(
  'a reminder with id {string} for the crops {string} was dismissed by the system as {word}',
  async function (this: AgroWorld, id: string, crops: string, code: string) {
    const plantInstanceIds = cropIdsOf(this, crops);
    const [first] = plantInstanceIds;
    assert.exists(first, 'A crop reminder needs at least one crop');
    const reminder = ReminderMother.pendingForCrop({
      id,
      ...(await storedCropOwnership(first)),
      plantInstanceIds
    });
    reminder.dismissBySystem(asDismissalCode(code), ReminderMother.SYSTEM_AT);

    await seedReminder(this, reminder);
  }
);

Given(
  'the bed {string} was deleted with its deletion staged',
  async function (this: AgroWorld, bedName: string) {
    const repository = bedRepository();
    const bed = await repository.findById(named(this, bedName));
    assert.exists(bed, `Bed ${bedName} is not stored`);

    const current = bedDomainMapper.toPrimitives(bed);
    bed.markAsDeleted('gardener', suite().clock.now());
    await repository.updateWithDiff(current, bedDomainMapper.toPrimitives(bed));
    await outbox().stage(bed.pullDomainEvents());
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
