import { asClass, asValue } from 'awilix';
import type { Db } from 'mongodb';
import { v7 as uuidv7 } from 'uuid';

import { up as createBedLocationIdIndex } from '../../../../../../migrations/scripts/20261105120000-bed-location-id-index.js';
import { up as createOutboxCollection } from '../../../../../../migrations/scripts/20261114120000-create-outbox-collection.js';
import { up as createProcessedEventsCollection } from '../../../../../../migrations/scripts/20261116120000-create-processed-events-collection.js';
import { up as createBedsSoftDeletedIndex } from '../../../../../../migrations/scripts/20261117120000-create-beds-soft-deleted-index.js';
import { up as createGreenhousesCollection } from '../../../../../../migrations/scripts/20261215120000-create-greenhouses-collection.js';
import type { BedPrimitives } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/types/BedPrimitives.js';
import type { BedRepository } from '../../../../../../src/Contexts/Agro/Beds/domain/repositories/interfaces/BedRepository.js';
import { MongoBedRepository } from '../../../../../../src/Contexts/Agro/Beds/infrastructure/persistence/MongoBedRepository.js';
import { bedDomainMapper } from '../../../../../../src/Contexts/Agro/Beds/mappers/bedDomainMapper.js';
import { bedPersistenceMapper } from '../../../../../../src/Contexts/Agro/Beds/mappers/bedPersistenceMapper.js';
import type { GreenhousePrimitives } from '../../../../../../src/Contexts/Agro/Greenhouses/domain/entities/types/GreenhousePrimitives.js';
import type { GreenhouseRepository } from '../../../../../../src/Contexts/Agro/Greenhouses/domain/repositories/interfaces/GreenhouseRepository.js';
import { MongoGreenhouseRepository } from '../../../../../../src/Contexts/Agro/Greenhouses/infrastructure/persistence/MongoGreenhouseRepository.js';
import { greenhousePersistenceMapper } from '../../../../../../src/Contexts/Agro/Greenhouses/mappers/greenhousePersistenceMapper.js';
import { DeleteContentsOnLocationDeletedConsumer } from '../../../../../../src/Contexts/Agro/Locations/application/consumers/DeleteContentsOnLocationDeletedConsumer.js';
import { LocationContentsCascade } from '../../../../../../src/Contexts/Agro/Locations/application/services/LocationContentsCascade.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import type { KafkaDomainEventEnvelope } from '../../../../../../src/Contexts/shared/application/consumers/index.js';
import type { UnitOfWork } from '../../../../../../src/Contexts/shared/application/interfaces/index.js';
import type { OutboxRepository } from '../../../../../../src/Contexts/shared/application/outbox/OutboxRepository.js';
import { MongoProcessedEventsRepository } from '../../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoProcessedEventsRepository.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { random } from '../../../../shared/fixtures/random.js';
import { BedFactory } from '../../../Beds/domain/mothers/BedFactory.js';
import { GreenhouseFactory } from '../../../Greenhouses/domain/mothers/GreenhouseFactory.js';

let context: DbTestContext;
let db: Db;
let bedRepository: BedRepository;
let greenhouseRepository: GreenhouseRepository;
let outboxRepository: OutboxRepository;
let consumer: DeleteContentsOnLocationDeletedConsumer;

class ForcedFailure extends Error {}

const DELETED_BY = 'test-deleter';
const OCCURRED_AT = '2026-12-17T12:00:00.000Z';

const buildEnvelope = (
  locationId: string,
  ownerId: string,
  overrides: Partial<KafkaDomainEventEnvelope> = {}
): KafkaDomainEventEnvelope => ({
  eventId: uuidv7(),
  eventName: 'location.deleted',
  aggregateId: locationId,
  occurredAt: OCCURRED_AT,
  payload: {
    locationId,
    ownerId,
    deletedBy: DELETED_BY,
    occurredAt: OCCURRED_AT
  },
  ...overrides
});

const stagedBedDeletedEvents = async () =>
  db.collection('outbox').find({ eventName: 'bed.deleted' }).toArray();

const processedEventClaims = async (consumerName: string) =>
  db.collection('processed_events').find({ consumer: consumerName }).toArray();

const storedContents = async (
  userId: string,
  greenhouseId: string,
  bedId: string
): Promise<{
  greenhouse: GreenhousePrimitives | undefined;
  bed: BedPrimitives | undefined;
}> => {
  const greenhouses = await greenhouseRepository.findAllOwnedBy(userId);
  const [bed] = await bedRepository.findOwnedByIds([bedId], userId);

  return {
    greenhouse: greenhouses.find((g) => g.id === greenhouseId)?.toPrimitives(),
    bed: bed && bedDomainMapper.toPrimitives(bed)
  };
};

describe('LocationContentsCascade (integration with MongoDB)', () => {
  beforeAll(async () => {
    context = await createDbTestContext({
      bedPersistenceMapper: asValue(bedPersistenceMapper),
      bedRepository: asClass(MongoBedRepository).singleton(),
      greenhousePersistenceMapper: asValue(greenhousePersistenceMapper),
      greenhouseRepository: asClass(MongoGreenhouseRepository).singleton()
    });
    db = context.db;

    await createGreenhousesCollection(db);
    await createOutboxCollection(db);
    await createProcessedEventsCollection(db);
    await createBedsSoftDeletedIndex(db);
    await createBedLocationIdIndex(db);

    const { container } = context;
    bedRepository = container.resolve<BedRepository>('bedRepository');
    greenhouseRepository = container.resolve<GreenhouseRepository>(
      'greenhouseRepository'
    );
    outboxRepository = container.resolve<OutboxRepository>('outboxRepository');
    const unitOfWork = container.resolve<UnitOfWork>('unitOfWork');
    const processedEventsRepository = new MongoProcessedEventsRepository({
      db
    });
    const locationContentsCascade = new LocationContentsCascade({
      unitOfWork,
      greenhouseRepository,
      bedRepository,
      outboxRepository
    });
    consumer = new DeleteContentsOnLocationDeletedConsumer({
      processedEventsRepository,
      locationContentsCascade,
      unitOfWork,
      logger: container.resolve('logger')
    });
  });

  beforeEach(async () => {
    await context.reset();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await context.close();
  });

  it('commits the claim, greenhouse and bed writes, and staged bed.deleted records together', async () => {
    const userId = randomUserId();
    const locationId = random.uuid();

    const greenhouse = GreenhouseFactory.create({ userId, locationId });
    const bed = BedFactory.create({ userId, locationId });
    await greenhouseRepository.create(greenhouse);
    await bedRepository.save(bed);

    const envelope = buildEnvelope(locationId, userId);
    await consumer.handle(envelope);

    const storedGreenhouses = await greenhouseRepository.findAllOwnedBy(userId);
    const deletedGh = storedGreenhouses.find((g) => g.id === greenhouse.id);
    expect(deletedGh?.isDeleted()).toBe(true);

    const storedBeds = await bedRepository.findOwnedByIds([bed.id], userId);
    expect(storedBeds[0]?.isDeleted).toBe(true);

    const staged = await stagedBedDeletedEvents();
    expect(staged).toHaveLength(1);
    expect(staged[0]).toMatchObject({
      eventName: 'bed.deleted',
      aggregateId: bed.id,
      payload: {
        bedId: bed.id,
        ownerId: userId,
        deletedBy: DELETED_BY
      }
    });

    const claims = await processedEventClaims(consumer.name);
    expect(claims).toHaveLength(1);
    expect(claims[0]?.eventId).toBe(envelope.eventId);
  });

  it('rolls everything back when outbox staging fails: no claim, no deleted item, no outbox record', async () => {
    const userId = randomUserId();
    const locationId = random.uuid();

    const greenhouse = GreenhouseFactory.create({ userId, locationId });
    const bed = BedFactory.create({ userId, locationId });
    await greenhouseRepository.create(greenhouse);
    await bedRepository.save(bed);

    jest
      .spyOn(outboxRepository, 'stage')
      .mockRejectedValue(new ForcedFailure('Outbox stage failure'));

    const envelope = buildEnvelope(locationId, userId);
    await expect(consumer.handle(envelope)).rejects.toThrow(ForcedFailure);

    const activeGh = await greenhouseRepository.findActiveByLocation(
      locationId,
      userId
    );
    expect(activeGh).toHaveLength(1);

    const activeBeds = await bedRepository.findActiveByLocation(
      locationId,
      userId
    );
    expect(activeBeds).toHaveLength(1);

    expect(await stagedBedDeletedEvents()).toHaveLength(0);
    expect(await processedEventClaims(consumer.name)).toHaveLength(0);
  });

  it('leaves already deleted bed and greenhouse untouched: same deletedAt, updater and version', async () => {
    const userId = randomUserId();
    const locationId = random.uuid();
    const originalDate = new Date('2026-01-01T00:00:00.000Z');

    const greenhouse = GreenhouseFactory.create({
      userId,
      locationId,
      status: 'deleted',
      deletedAt: originalDate
    });
    const bed = BedFactory.create({ userId, locationId });
    bed.markAsDeleted('original-deleter', originalDate);

    await greenhouseRepository.create(greenhouse);
    await bedRepository.save(bed);
    const before = await storedContents(userId, greenhouse.id, bed.id);

    const envelope = buildEnvelope(locationId, userId);
    await consumer.handle(envelope);

    const after = await storedContents(userId, greenhouse.id, bed.id);
    expect(after).toEqual(before);
    expect(after.bed?.deletedAt).toBe(originalDate.toISOString());
    expect(after.bed?.metadata.updatedBy).toBe('original-deleter');
    expect(await stagedBedDeletedEvents()).toHaveLength(0);
  });

  it('keeps greenhouses and beds of another location of the same owner active', async () => {
    const userId = randomUserId();
    const locationToDelete = random.uuid();
    const otherLocation = random.uuid();

    const bedInDeleted = BedFactory.create({
      userId,
      locationId: locationToDelete
    });
    const bedInOther = BedFactory.create({
      userId,
      locationId: otherLocation
    });
    const ghInOther = GreenhouseFactory.create({
      userId,
      locationId: otherLocation
    });

    await bedRepository.save(bedInDeleted);
    await bedRepository.save(bedInOther);
    await greenhouseRepository.create(ghInOther);

    const envelope = buildEnvelope(locationToDelete, userId);
    await consumer.handle(envelope);

    const activeInOther = await bedRepository.findActiveByLocation(
      otherLocation,
      userId
    );
    expect(activeInOther.map((b) => b.id)).toEqual([bedInOther.id]);

    const activeGhInOther = await greenhouseRepository.findActiveByLocation(
      otherLocation,
      userId
    );
    expect(activeGhInOther.map((g) => g.id)).toEqual([ghInOther.id]);
  });

  it('leaves a bed already relocated to another location active', async () => {
    const userId = randomUserId();
    const deletedLocation = random.uuid();
    const targetLocation = random.uuid();

    const relocatedBed = BedFactory.create({
      userId,
      locationId: targetLocation
    });
    await bedRepository.save(relocatedBed);

    const envelope = buildEnvelope(deletedLocation, userId);
    await consumer.handle(envelope);

    const [stored] = await bedRepository.findOwnedByIds(
      [relocatedBed.id],
      userId
    );
    expect(stored?.isDeleted).toBe(false);
    expect(await stagedBedDeletedEvents()).toHaveLength(0);
  });

  it('skips redelivered event on claim check with no new bed.deleted staged', async () => {
    const userId = randomUserId();
    const locationId = random.uuid();
    const bed = BedFactory.create({ userId, locationId });
    await bedRepository.save(bed);

    const envelope = buildEnvelope(locationId, userId);
    await consumer.handle(envelope);
    expect(await stagedBedDeletedEvents()).toHaveLength(1);

    await consumer.handle(envelope);
    expect(await stagedBedDeletedEvents()).toHaveLength(1);
    expect(await processedEventClaims(consumer.name)).toHaveLength(1);
  });
});
