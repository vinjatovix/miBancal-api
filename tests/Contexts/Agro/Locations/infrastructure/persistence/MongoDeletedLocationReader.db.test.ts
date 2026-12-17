import { asClass, asValue } from 'awilix';
import { Collection, type Document, type MongoClient } from 'mongodb';

import { up as createBedLocationIdIndex } from '../../../../../../migrations/scripts/20261105120000-bed-location-id-index.js';
import { up as createBedsSoftDeletedIndex } from '../../../../../../migrations/scripts/20261117120000-create-beds-soft-deleted-index.js';
import { up as createGreenhousesCollection } from '../../../../../../migrations/scripts/20261215120000-create-greenhouses-collection.js';
import { up as createLocationsSoftDeletedIndex } from '../../../../../../migrations/scripts/20261217120000-create-locations-soft-deleted-index.js';
import type { BedRepository } from '../../../../../../src/Contexts/Agro/Beds/domain/repositories/interfaces/BedRepository.js';
import { MongoBedRepository } from '../../../../../../src/Contexts/Agro/Beds/infrastructure/persistence/MongoBedRepository.js';
import { bedPersistenceMapper } from '../../../../../../src/Contexts/Agro/Beds/mappers/bedPersistenceMapper.js';
import type { GreenhouseRepository } from '../../../../../../src/Contexts/Agro/Greenhouses/domain/repositories/interfaces/GreenhouseRepository.js';
import { MongoGreenhouseRepository } from '../../../../../../src/Contexts/Agro/Greenhouses/infrastructure/persistence/MongoGreenhouseRepository.js';
import { greenhousePersistenceMapper } from '../../../../../../src/Contexts/Agro/Greenhouses/mappers/greenhousePersistenceMapper.js';
import type { Location } from '../../../../../../src/Contexts/Agro/Locations/domain/entities/Location.js';
import type { LocationRepository } from '../../../../../../src/Contexts/Agro/Locations/domain/repositories/interfaces/LocationRepository.js';
import { MongoDeletedLocationReader } from '../../../../../../src/Contexts/Agro/Locations/infrastructure/persistence/MongoDeletedLocationReader.js';
import { MongoLocationRepository } from '../../../../../../src/Contexts/Agro/Locations/infrastructure/persistence/MongoLocationRepository.js';
import { locationPersistenceMapper } from '../../../../../../src/Contexts/Agro/Locations/mappers/locationPersistenceMapper.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { random } from '../../../../shared/fixtures/random.js';
import { BedFactory } from '../../../Beds/domain/mothers/BedFactory.js';
import { GreenhouseFactory } from '../../../Greenhouses/domain/mothers/GreenhouseFactory.js';
import { LocationFactory } from '../../domain/mothers/LocationFactory.js';

let context: DbTestContext;
let locationRepository: LocationRepository;
let bedRepository: BedRepository;
let greenhouseRepository: GreenhouseRepository;
let reader: MongoDeletedLocationReader;
let client: MongoClient;

async function saveSoftDeletedLocation(
  deletedBy: string,
  deletedAt: Date,
  userId = randomUserId()
): Promise<Location> {
  const location = LocationFactory.domainBase({ userId });
  location.markAsDeleted(deletedBy, deletedAt);
  await locationRepository.create(location);
  return location;
}

async function pipelineSentBy(
  read: () => Promise<unknown>
): Promise<Document[]> {
  const aggregateSpy = jest.spyOn(Collection.prototype, 'aggregate');

  try {
    await read();
    const [pipeline] = aggregateSpy.mock.calls.at(-1) ?? [];
    if (pipeline === undefined) throw new TypeError('No aggregate was sent');

    return pipeline;
  } finally {
    aggregateSpy.mockRestore();
  }
}

describe('MongoDeletedLocationReader (integration)', () => {
  const CUTOFF = new Date('2026-12-17T12:00:00.000Z');
  const BEFORE_CUTOFF = new Date('2026-12-17T10:00:00.000Z');

  beforeAll(async () => {
    context = await createDbTestContext({
      locationPersistenceMapper: asValue(locationPersistenceMapper),
      locationRepository: asClass(MongoLocationRepository).singleton(),
      bedPersistenceMapper: asValue(bedPersistenceMapper),
      bedRepository: asClass(MongoBedRepository).singleton(),
      greenhousePersistenceMapper: asValue(greenhousePersistenceMapper),
      greenhouseRepository: asClass(MongoGreenhouseRepository).singleton()
    });
    client = context.client;
    const { container } = context;
    locationRepository =
      container.resolve<LocationRepository>('locationRepository');
    bedRepository = container.resolve<BedRepository>('bedRepository');
    greenhouseRepository = container.resolve<GreenhouseRepository>(
      'greenhouseRepository'
    );
    reader = new MongoDeletedLocationReader({ db: client.db() });

    await createGreenhousesCollection(client.db());
    await createBedsSoftDeletedIndex(client.db());
    await createBedLocationIdIndex(client.db());
    await createLocationsSoftDeletedIndex(client.db());
  });

  beforeEach(async () => {
    await context.reset();
  });

  afterAll(async () => {
    await context.close();
  });

  it('returns deleted locations with active contents deleted before cutoff, oldest deletion first', async () => {
    const newerLoc = await saveSoftDeletedLocation(
      'newer-deleter',
      new Date('2026-12-17T11:00:00.000Z')
    );
    const olderLoc = await saveSoftDeletedLocation(
      'older-deleter',
      new Date('2026-12-17T08:00:00.000Z')
    );

    const bed = BedFactory.create({
      userId: olderLoc.userId,
      locationId: olderLoc.id
    });
    const gh = GreenhouseFactory.create({
      userId: newerLoc.userId,
      locationId: newerLoc.id
    });
    await bedRepository.save(bed);
    await greenhouseRepository.create(gh);

    const found = await reader.findLocationsWithActiveContents(CUTOFF);

    expect(found).toEqual([
      {
        id: olderLoc.id,
        ownerId: olderLoc.userId,
        deletedBy: 'older-deleter',
        deletedAt: new Date('2026-12-17T08:00:00.000Z')
      },
      {
        id: newerLoc.id,
        ownerId: newerLoc.userId,
        deletedBy: 'newer-deleter',
        deletedAt: new Date('2026-12-17T11:00:00.000Z')
      }
    ]);
  });

  it('skips locations deleted after the cutoff', async () => {
    const afterCutoffLoc = await saveSoftDeletedLocation(
      'deleter',
      new Date(CUTOFF.getTime() + 10_000)
    );
    const bed = BedFactory.create({
      userId: afterCutoffLoc.userId,
      locationId: afterCutoffLoc.id
    });
    await bedRepository.save(bed);

    const found = await reader.findLocationsWithActiveContents(CUTOFF);

    expect(found).toEqual([]);
  });

  it('skips locations whose contents are all deleted', async () => {
    const loc = await saveSoftDeletedLocation('deleter', BEFORE_CUTOFF);
    const bed = BedFactory.create({
      userId: loc.userId,
      locationId: loc.id
    });
    bed.markAsDeleted('deleter', BEFORE_CUTOFF);
    const gh = GreenhouseFactory.create({
      userId: loc.userId,
      locationId: loc.id,
      status: 'deleted',
      deletedAt: BEFORE_CUTOFF
    });
    await bedRepository.save(bed);
    await greenhouseRepository.create(gh);

    const found = await reader.findLocationsWithActiveContents(CUTOFF);

    expect(found).toEqual([]);
  });

  it('skips content of another owner that points at the location', async () => {
    const loc = await saveSoftDeletedLocation('deleter', BEFORE_CUTOFF);
    const foreignUser = randomUserId();
    const foreignBed = BedFactory.create({
      userId: foreignUser,
      locationId: loc.id
    });
    const foreignGh = GreenhouseFactory.create({
      userId: foreignUser,
      locationId: loc.id
    });
    await bedRepository.save(foreignBed);
    await greenhouseRepository.create(foreignGh);

    const found = await reader.findLocationsWithActiveContents(CUTOFF);

    expect(found).toEqual([]);
  });

  it("skips an emptied location when its owner's active contents sit in another location", async () => {
    const loc = await saveSoftDeletedLocation('deleter', BEFORE_CUTOFF);
    const otherLocationId = random.uuid();
    const bedElsewhere = BedFactory.create({
      userId: loc.userId,
      locationId: otherLocationId
    });
    const ghElsewhere = GreenhouseFactory.create({
      userId: loc.userId,
      locationId: otherLocationId
    });
    await bedRepository.save(bedElsewhere);
    await greenhouseRepository.create(ghElsewhere);

    const found = await reader.findLocationsWithActiveContents(CUTOFF);

    expect(found).toEqual([]);
  });

  it('serves the locations and lookups from indexes, never a collection scan', async () => {
    const loc = await saveSoftDeletedLocation('deleter', BEFORE_CUTOFF);
    const bed = BedFactory.create({
      userId: loc.userId,
      locationId: loc.id
    });
    const gh = GreenhouseFactory.create({
      userId: loc.userId,
      locationId: loc.id
    });
    await bedRepository.save(bed);
    await greenhouseRepository.create(gh);

    const pipeline = await pipelineSentBy(() =>
      reader.findLocationsWithActiveContents(CUTOFF)
    );
    const explain = await client
      .db()
      .collection('locations')
      .aggregate(pipeline)
      .explain('executionStats');
    const plan = JSON.stringify(explain);
    const lookups = (explain.stages as Document[]).filter(
      (stage) => '$lookup' in stage
    );

    expect(plan).not.toContain('COLLSCAN');
    expect(plan).toContain('locations_soft_deleted_deletedAt');
    for (const lookup of lookups) {
      expect(lookup.collectionScans).toBe(0);
    }
    const indexesUsed = lookups.flatMap((l) => l.indexesUsed as string[]);
    expect(indexesUsed).toContain('beds_userId_locationId');
    expect(indexesUsed).toContain('greenhouses_user_location_idx');
  });
});
