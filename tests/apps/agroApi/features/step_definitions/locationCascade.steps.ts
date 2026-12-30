import { Given, Then, When } from '@cucumber/cucumber';
import { assert } from 'chai';

import { MongoBedRepository } from '../../../../../src/Contexts/Agro/Beds/infrastructure/persistence/MongoBedRepository.js';
import { bedPersistenceMapper } from '../../../../../src/Contexts/Agro/Beds/mappers/bedPersistenceMapper.js';
import { MongoGreenhouseRepository } from '../../../../../src/Contexts/Agro/Greenhouses/infrastructure/persistence/MongoGreenhouseRepository.js';
import { greenhousePersistenceMapper } from '../../../../../src/Contexts/Agro/Greenhouses/mappers/greenhousePersistenceMapper.js';
import { DeleteContentsOnLocationDeletedConsumer } from '../../../../../src/Contexts/Agro/Locations/application/consumers/DeleteContentsOnLocationDeletedConsumer.js';
import { DeletedLocationSweeper } from '../../../../../src/Contexts/Agro/Locations/application/services/DeletedLocationSweeper.js';
import { LocationContentsCascade } from '../../../../../src/Contexts/Agro/Locations/application/services/LocationContentsCascade.js';
import { MongoDeletedLocationReader } from '../../../../../src/Contexts/Agro/Locations/infrastructure/persistence/MongoDeletedLocationReader.js';
import { MongoLocationRepository } from '../../../../../src/Contexts/Agro/Locations/infrastructure/persistence/MongoLocationRepository.js';
import { locationDomainMapper } from '../../../../../src/Contexts/Agro/Locations/mappers/locationDomainMapper.js';
import { locationPersistenceMapper } from '../../../../../src/Contexts/Agro/Locations/mappers/locationPersistenceMapper.js';
import { RemoveCropsOnBedDeletedConsumer } from '../../../../../src/Contexts/Agro/PlantInstances/application/consumers/RemoveCropsOnBedDeletedConsumer.js';
import { MongoPlantInstanceRepository } from '../../../../../src/Contexts/Agro/PlantInstances/infrastructure/persistence/MongoPlantInstanceRepository.js';
import { plantInstancePersistenceMapper } from '../../../../../src/Contexts/Agro/PlantInstances/mappers/plantInstancePersistenceMapper.js';
import { AlignRemindersOnCropTransplantedConsumer } from '../../../../../src/Contexts/Agro/Reminders/application/consumers/AlignRemindersOnCropTransplantedConsumer.js';
import { DismissRemindersOnBedDeletedConsumer } from '../../../../../src/Contexts/Agro/Reminders/application/consumers/DismissRemindersOnBedDeletedConsumer.js';
import { DismissRemindersOnBedEmptiedConsumer } from '../../../../../src/Contexts/Agro/Reminders/application/consumers/DismissRemindersOnBedEmptiedConsumer.js';
import { DismissRemindersOnCropRemovedConsumer } from '../../../../../src/Contexts/Agro/Reminders/application/consumers/DismissRemindersOnCropRemovedConsumer.js';
import { RemindersFollowCrops } from '../../../../../src/Contexts/Agro/Reminders/application/services/RemindersFollowCrops.js';
import { MongoReminderRepository } from '../../../../../src/Contexts/Agro/Reminders/infrastructure/persistence/MongoReminderRepository.js';
import { reminderPersistenceMapper } from '../../../../../src/Contexts/Agro/Reminders/mappers/reminderPersistenceMapper.js';
import type { DomainEventConsumer } from '../../../../../src/Contexts/shared/application/consumers/index.js';
import { runWithCausation } from '../../../../../src/Contexts/shared/infrastructure/outbox/causationScope.js';
import {
  fromMongoId,
  toMongoId
} from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import { MongoOutboxRepository } from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoOutboxRepository.js';
import { MongoProcessedEventsRepository } from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoProcessedEventsRepository.js';
import { MongoUnitOfWork } from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoUnitOfWork.js';
import { buildLogger } from '../../../../../src/Contexts/shared/plugins/index.js';
import {
  currentResponse,
  rawCollection,
  readStagedEnvelopes,
  softDeleteDocument,
  suite,
  type AgroWorld
} from './utils/index.js';

type OutboxDoc = {
  payload?: {
    locationId?: string;
    ownerId?: string;
    deletedBy?: string;
    occurredAt?: string;
  };
};

type StoredDoc = {
  status?: string;
  deleted?: boolean;
  deletedAt?: string;
  metadata?: {
    updatedBy?: string;
  };
};

type StoredCropDoc = {
  instanceStatus: string;
  removedAt?: string;
  metadata?: {
    updatedBy?: string;
  };
};

type BedOutboxDoc = {
  aggregateId?: string;
  payload?: {
    bedId?: string;
    ownerId?: string;
    deletedBy?: string;
    occurredAt?: string;
  };
};

type StoredLocationDeletion = {
  ownerId: string;
  deletedBy: string;
  deletedAt: string;
};

type StoredVersionedDoc = StoredDoc & { version?: number };

const storedLocation = async (
  locationId: string
): Promise<StoredLocationDeletion> => {
  const location = (await rawCollection('locations').findOne({
    _id: toMongoId(locationId)
  })) as unknown as (StoredDoc & { userId?: unknown }) | null;
  const deletedAt = location?.deletedAt;
  const deletedBy = location?.metadata?.updatedBy;
  if (!location || deletedAt === undefined || deletedBy === undefined) {
    throw new TypeError(`Location ${locationId} is not stored as deleted`);
  }

  return { ownerId: fromMongoId(location.userId), deletedBy, deletedAt };
};

const storedDocumentOf = async (
  collectionName: string,
  id: string
): Promise<StoredVersionedDoc> => {
  const document = (await rawCollection(collectionName).findOne({
    _id: toMongoId(id)
  })) as unknown as StoredVersionedDoc | null;
  if (!document) {
    throw new TypeError(`No ${collectionName} document ${id}`);
  }

  return document;
};

const recordEarlierDeletion = async (
  collectionName: 'beds' | 'greenhouses',
  id: string,
  deletedAt: string,
  deletedBy: string,
  version: number
): Promise<void> => {
  const deletionFlag =
    collectionName === 'beds' ? { deleted: true } : { status: 'deleted' };
  await softDeleteDocument(collectionName, id, {
    ...deletionFlag,
    deletedAt,
    'metadata.updatedAt': new Date(deletedAt),
    'metadata.updatedBy': deletedBy,
    version
  });
};

const assertEarlierDeletionKept = (
  document: StoredVersionedDoc,
  deletedAt: string,
  deletedBy: string,
  version: number
): void => {
  assert.strictEqual(document.deletedAt, deletedAt);
  assert.strictEqual(document.metadata?.updatedBy, deletedBy);
  assert.strictEqual(document.version, version);
};

const buildConsumers = (): DomainEventConsumer[] => {
  const db = suite().client.db();
  const logger = buildLogger('cucumberCascadeConsumers');
  const unitOfWork = new MongoUnitOfWork({ DBClient: suite().client, logger });
  const processedEventsRepository = new MongoProcessedEventsRepository({ db });
  const clock = suite().clock.now;

  const greenhouseRepository = new MongoGreenhouseRepository({
    db,
    greenhousePersistenceMapper
  });
  const bedRepository = new MongoBedRepository({
    db,
    bedPersistenceMapper
  });
  const outboxRepository = new MongoOutboxRepository({ db });

  const locationContentsCascade = new LocationContentsCascade({
    unitOfWork,
    greenhouseRepository,
    bedRepository,
    outboxRepository
  });

  const plantInstanceRepository = new MongoPlantInstanceRepository({
    db,
    plantInstancePersistenceMapper
  });

  const reminderRepository = new MongoReminderRepository({
    db,
    reminderPersistenceMapper
  });

  return [
    new DeleteContentsOnLocationDeletedConsumer({
      processedEventsRepository,
      locationContentsCascade,
      unitOfWork,
      logger
    }),
    new RemoveCropsOnBedDeletedConsumer({
      processedEventsRepository,
      bedRepository: new MongoBedRepository({ db, bedPersistenceMapper }),
      plantInstanceRepository,
      unitOfWork,
      logger
    }),
    new DismissRemindersOnBedDeletedConsumer({
      processedEventsRepository,
      reminderRepository,
      plantInstanceRepository,
      unitOfWork,
      logger,
      clock
    }),
    new DismissRemindersOnCropRemovedConsumer({
      processedEventsRepository,
      reminderRepository,
      plantInstanceRepository,
      unitOfWork,
      logger,
      clock
    }),
    new DismissRemindersOnBedEmptiedConsumer({
      processedEventsRepository,
      bedRepository,
      plantInstanceRepository,
      reminderRepository,
      unitOfWork,
      logger,
      clock
    }),
    new AlignRemindersOnCropTransplantedConsumer({
      processedEventsRepository,
      remindersFollowCrops: new RemindersFollowCrops({
        reminderRepository,
        plantInstanceRepository
      }),
      unitOfWork,
      logger,
      clock
    })
  ];
};

const processStagedEventsUntilNoneRemain = async (): Promise<void> => {
  const consumers = buildConsumers();
  let previousCount = -1;

  while (true) {
    const envelopes = await readStagedEnvelopes();
    if (envelopes.length === previousCount) {
      break;
    }
    previousCount = envelopes.length;

    for (const envelope of envelopes) {
      for (const consumer of consumers) {
        if (consumer.eventNames.has(envelope.eventName)) {
          await runWithCausation(envelope.eventId, () =>
            consumer.handle(envelope)
          );
        }
      }
    }
  }
};

When(
  'the domain event consumers process staged events until none remain',
  processStagedEventsUntilNoneRemain
);

Then(
  'the staged {string} outbox records for bed {string} should have causationId of the {string} record for location {string}',
  async function (
    this: AgroWorld,
    bedEventName: string,
    bedName: string,
    locationEventName: string,
    locationName: string
  ) {
    const locationId = this.namedIds.get(locationName);
    const bedId = this.namedIds.get(bedName);
    assert.exists(locationId, `Location ${locationName} not found`);
    assert.exists(bedId, `Bed ${bedName} not found`);

    const locationRecord = await rawCollection('outbox').findOne({
      eventName: locationEventName,
      aggregateId: locationId
    });
    assert.exists(locationRecord, 'Location outbox record not found');

    const bedRecords = (await rawCollection('outbox')
      .find({ eventName: bedEventName, aggregateId: bedId })
      .toArray()) as unknown as Array<{ causationId?: string }>;
    assert.isNotEmpty(bedRecords, 'No bed outbox records found');

    for (const record of bedRecords) {
      assert.strictEqual(record.causationId, locationRecord?._id.toString());
    }
  }
);

Then(
  'a {string} outbox record should be staged for the location {string}',
  async function (this: AgroWorld, eventName: string, locationName: string) {
    const locationId = this.namedIds.get(locationName);
    assert.exists(locationId, `Location ${locationName} was not seeded`);

    const docs = (await rawCollection('outbox')
      .find({ eventName, aggregateId: locationId })
      .toArray()) as unknown as OutboxDoc[];

    assert.lengthOf(
      docs,
      1,
      `expected exactly one ${eventName} record for location`
    );
    const location = await storedLocation(locationId);
    assert.deepEqual(docs[0]?.payload, {
      locationId,
      ownerId: location.ownerId,
      deletedBy: location.deletedBy,
      occurredAt: location.deletedAt
    });
  }
);

Then(
  'the greenhouse {string} should be deleted at the deletion instant of location {string}',
  async function (
    this: AgroWorld,
    greenhouseName: string,
    locationName: string
  ) {
    const locationId = this.namedIds.get(locationName);
    const greenhouseId = this.namedIds.get(greenhouseName);
    assert.exists(locationId, `Location ${locationName} not found`);
    assert.exists(greenhouseId, `Greenhouse ${greenhouseName} not found`);

    const location = (await rawCollection('locations').findOne({
      _id: toMongoId(locationId)
    })) as unknown as StoredDoc | null;
    const greenhouse = (await rawCollection('greenhouses').findOne({
      _id: toMongoId(greenhouseId)
    })) as unknown as StoredDoc | null;

    assert.exists(location, 'Location not stored');
    assert.exists(greenhouse, 'Greenhouse not stored');
    assert.strictEqual(greenhouse?.status, 'deleted');
    assert.strictEqual(greenhouse?.deletedAt, location?.deletedAt);
    assert.strictEqual(
      greenhouse?.metadata?.updatedBy,
      location?.metadata?.updatedBy
    );
  }
);

Then(
  'the bed {string} should be deleted at the deletion instant of location {string}',
  async function (this: AgroWorld, bedName: string, locationName: string) {
    const locationId = this.namedIds.get(locationName);
    const bedId = this.namedIds.get(bedName);
    assert.exists(locationId, `Location ${locationName} not found`);
    assert.exists(bedId, `Bed ${bedName} not found`);

    const location = (await rawCollection('locations').findOne({
      _id: toMongoId(locationId)
    })) as unknown as StoredDoc | null;
    const bed = (await rawCollection('beds').findOne({
      _id: toMongoId(bedId)
    })) as unknown as StoredDoc | null;

    assert.exists(location, 'Location not stored');
    assert.exists(bed, 'Bed not stored');
    assert.strictEqual(bed?.deleted, true);
    assert.strictEqual(bed?.deletedAt, location?.deletedAt);
    assert.strictEqual(bed?.metadata?.updatedBy, location?.metadata?.updatedBy);
  }
);

Then(
  'a {string} outbox record should be staged for the bed {string} with the deletion of location {string}',
  async function (
    this: AgroWorld,
    eventName: string,
    bedName: string,
    locationName: string
  ) {
    const bedId = this.namedIds.get(bedName);
    const locationId = this.namedIds.get(locationName);
    assert.exists(bedId, `Bed ${bedName} was not seeded`);
    assert.exists(locationId, `Location ${locationName} was not seeded`);

    const docs = (await rawCollection('outbox')
      .find({ eventName, aggregateId: bedId })
      .toArray()) as unknown as BedOutboxDoc[];

    assert.lengthOf(
      docs,
      1,
      `expected exactly one ${eventName} record for bed`
    );
    const location = await storedLocation(locationId);
    assert.deepEqual(docs[0]?.payload, {
      bedId,
      ownerId: location.ownerId,
      deletedBy: location.deletedBy,
      occurredAt: location.deletedAt
    });
  }
);

Then(
  'the crops of bed {string} should be retired at the deletion instant of location {string}',
  async function (this: AgroWorld, bedName: string, locationName: string) {
    const locationId = this.namedIds.get(locationName);
    const bedId = this.namedIds.get(bedName);
    assert.exists(locationId, `Location ${locationName} not found`);
    assert.exists(bedId, `Bed ${bedName} not found`);

    const location = (await rawCollection('locations').findOne({
      _id: toMongoId(locationId)
    })) as unknown as StoredDoc | null;
    assert.exists(location, 'Location not stored');

    const crops = (await rawCollection('plant_instances')
      .find({ bedId: toMongoId(bedId) })
      .toArray()) as unknown as StoredCropDoc[];
    assert.isNotEmpty(crops, `Bed ${bedName} has no crops`);

    for (const crop of crops) {
      assert.strictEqual(crop.instanceStatus, 'removed');
      assert.strictEqual(crop.removedAt, location?.deletedAt);
      assert.strictEqual(
        crop.metadata?.updatedBy,
        location?.metadata?.updatedBy
      );
    }
  }
);

Given(
  'the location {string} was soft-deleted {int} minutes ago by {string}',
  async function (
    this: AgroWorld,
    locationName: string,
    minutesAgo: number,
    deletedBy: string
  ) {
    const locationId = this.namedIds.get(locationName);
    assert.exists(locationId, `Location ${locationName} not found`);

    const deletedAt = new Date(Date.now() - minutesAgo * 60 * 1000);
    await rawCollection('locations').updateOne(
      { _id: toMongoId(locationId) },
      {
        $set: {
          status: 'deleted',
          deletedAt: deletedAt.toISOString(),
          'metadata.updatedAt': deletedAt,
          'metadata.updatedBy': deletedBy
        }
      }
    );
  }
);

Given(
  'the location {string} was deleted by {string} with its deletion staged',
  async function (this: AgroWorld, locationName: string, deletedBy: string) {
    const db = suite().client.db();
    const locationId = this.namedIds.get(locationName);
    assert.exists(locationId, `Location ${locationName} not found`);
    const repository = new MongoLocationRepository({
      db,
      locationPersistenceMapper
    });
    const location = await repository.findById(locationId);
    assert.exists(location, `Location ${locationName} is not stored`);

    const before = locationDomainMapper.toPrimitives(location);
    location.markAsDeleted(deletedBy, suite().clock.now());
    await repository.updateWithDiff(
      before,
      locationDomainMapper.toPrimitives(location)
    );
    await new MongoOutboxRepository({ db }).stage(location.pullDomainEvents());
  }
);

Given(
  'the greenhouse {string} was deleted on {string} by {string} at version {int}',
  async function (
    this: AgroWorld,
    greenhouseName: string,
    deletedAt: string,
    deletedBy: string,
    version: number
  ) {
    const greenhouseId = this.namedIds.get(greenhouseName);
    assert.exists(greenhouseId, `Greenhouse ${greenhouseName} not found`);

    await recordEarlierDeletion(
      'greenhouses',
      greenhouseId,
      deletedAt,
      deletedBy,
      version
    );
  }
);

Given(
  'the bed {string} was deleted on {string} by {string} at version {int}',
  async function (
    this: AgroWorld,
    bedName: string,
    deletedAt: string,
    deletedBy: string,
    version: number
  ) {
    const bedId = this.namedIds.get(bedName);
    assert.exists(bedId, `Bed ${bedName} not found`);

    await recordEarlierDeletion('beds', bedId, deletedAt, deletedBy, version);
  }
);

Then(
  'the greenhouse {string} should still be deleted on {string} by {string} at version {int}',
  async function (
    this: AgroWorld,
    greenhouseName: string,
    deletedAt: string,
    deletedBy: string,
    version: number
  ) {
    const greenhouseId = this.namedIds.get(greenhouseName);
    assert.exists(greenhouseId, `Greenhouse ${greenhouseName} not found`);

    const greenhouse = await storedDocumentOf('greenhouses', greenhouseId);
    assert.strictEqual(greenhouse.status, 'deleted');
    assertEarlierDeletionKept(greenhouse, deletedAt, deletedBy, version);
  }
);

Then(
  'the bed {string} should still be deleted on {string} by {string} at version {int}',
  async function (
    this: AgroWorld,
    bedName: string,
    deletedAt: string,
    deletedBy: string,
    version: number
  ) {
    const bedId = this.namedIds.get(bedName);
    assert.exists(bedId, `Bed ${bedName} not found`);

    const bed = await storedDocumentOf('beds', bedId);
    assert.strictEqual(bed.deleted, true);
    assertEarlierDeletionKept(bed, deletedAt, deletedBy, version);
  }
);

Then(
  'the greenhouse {string} should still be active',
  async function (this: AgroWorld, greenhouseName: string) {
    const greenhouseId = this.namedIds.get(greenhouseName);
    assert.exists(greenhouseId, `Greenhouse ${greenhouseName} not found`);

    const greenhouse = await storedDocumentOf('greenhouses', greenhouseId);
    assert.strictEqual(greenhouse.status, 'active');
  }
);

const listedIds = async (world: AgroWorld): Promise<string[]> => {
  const response = await currentResponse(world);
  const items = response.body as { id: string }[];

  return items.map((item) => item.id);
};

Then(
  'the listed items should include {string}',
  async function (this: AgroWorld, name: string) {
    const id = this.namedIds.get(name);
    assert.exists(id, `${name} was not seeded`);

    assert.include(await listedIds(this), id);
  }
);

Then(
  'the listed items should not include {string}',
  async function (this: AgroWorld, name: string) {
    const id = this.namedIds.get(name);
    assert.exists(id, `${name} was not seeded`);

    assert.notInclude(await listedIds(this), id);
  }
);

const runLocationSweep = async (): Promise<void> => {
  const db = suite().client.db();
  const logger = buildLogger('cucumberLocationSweeper');
  const unitOfWork = new MongoUnitOfWork({ DBClient: suite().client, logger });
  const greenhouseRepository = new MongoGreenhouseRepository({
    db,
    greenhousePersistenceMapper
  });
  const bedRepository = new MongoBedRepository({
    db,
    bedPersistenceMapper
  });
  const outboxRepository = new MongoOutboxRepository({ db });
  const locationContentsCascade = new LocationContentsCascade({
    unitOfWork,
    greenhouseRepository,
    bedRepository,
    outboxRepository
  });
  const deletedLocationReader = new MongoDeletedLocationReader({ db });

  const sweeper = new DeletedLocationSweeper({
    deletedLocationReader,
    locationContentsCascade,
    logger
  });

  await sweeper.sweep();
};

Given('the location reconciliation sweep has run', runLocationSweep);

When('the location reconciliation sweep runs', runLocationSweep);

Then(
  'the bed {string} should still be active',
  async function (this: AgroWorld, bedName: string) {
    const bedId = this.namedIds.get(bedName);
    assert.exists(bedId, `Bed ${bedName} not found`);

    const bed = (await rawCollection('beds').findOne({
      _id: toMongoId(bedId)
    })) as unknown as StoredDoc | null;
    assert.exists(bed, `Bed ${bedName} not stored`);
    assert.strictEqual(bed?.deleted, false);
  }
);

Then(
  'the deleted bed {string} should keep geographic coordinates {float} and {float}',
  async function (
    this: AgroWorld,
    bedIdOrName: string,
    latitude: number,
    longitude: number
  ) {
    const bedId = this.namedIds.get(bedIdOrName) ?? bedIdOrName;

    const bed = (await rawCollection('beds').findOne({
      _id: toMongoId(bedId)
    })) as unknown as
      (StoredDoc & { latitude?: number; longitude?: number }) | null;
    assert.exists(bed, `Bed ${bedIdOrName} not stored`);
    assert.strictEqual(bed?.latitude, latitude);
    assert.strictEqual(bed?.longitude, longitude);
    assert.strictEqual(bed?.deleted, true);
  }
);

Then(
  'the staged {string} outbox records for bed {string} should have no causationId',
  async function (this: AgroWorld, eventName: string, bedName: string) {
    const bedId = this.namedIds.get(bedName);
    assert.exists(bedId, `Bed ${bedName} was not seeded`);

    const docs = (await rawCollection('outbox')
      .find({ eventName, aggregateId: bedId })
      .toArray()) as unknown as Array<{ causationId?: string }>;

    assert.isNotEmpty(docs, `No ${eventName} record found for bed`);
    for (const doc of docs) {
      assert.isUndefined(
        doc.causationId,
        `Expected causationId to be undefined, got ${doc.causationId}`
      );
    }
  }
);
