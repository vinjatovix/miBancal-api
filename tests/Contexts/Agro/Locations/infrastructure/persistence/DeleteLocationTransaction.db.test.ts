import { asClass } from 'awilix';
import type { Db } from 'mongodb';

import { up as createLocationsCollection } from '../../../../../../migrations/scripts/20261102000000-create-locations-collection.js';
import { up as createOutboxCollection } from '../../../../../../migrations/scripts/20261114120000-create-outbox-collection.js';
import { up as createSharingCollections } from '../../../../../../migrations/scripts/20261223120000-create-location-sharing-collections.js';
import { DeleteLocation } from '../../../../../../src/Contexts/Agro/Locations/application/useCases/DeleteLocation.js';
import type { Location } from '../../../../../../src/Contexts/Agro/Locations/domain/entities/Location.js';
import type { LocationRepository } from '../../../../../../src/Contexts/Agro/Locations/domain/repositories/interfaces/LocationRepository.js';
import type { InvitedEmailRepository } from '../../../../../../src/Contexts/Agro/LocationSharing/domain/repositories/interfaces/InvitedEmailRepository.js';
import type { LocationAccessRepository } from '../../../../../../src/Contexts/Agro/LocationSharing/domain/repositories/interfaces/LocationAccessRepository.js';
import { MongoInvitedEmailRepository } from '../../../../../../src/Contexts/Agro/LocationSharing/infrastructure/persistence/MongoInvitedEmailRepository.js';
import type { EventBus } from '../../../../../../src/Contexts/shared/application/eventBus/index.js';
import { toMongoId } from '../../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { InvitedEmailMother } from '../../../LocationSharing/domain/mothers/InvitedEmailMother.js';
import { LocationAccessMother } from '../../../LocationSharing/domain/mothers/LocationAccessMother.js';
import { gardenAccessComponents } from '../../../LocationSharing/fixtures/gardenAccessComponents.js';
import { LocationFactory } from '../../domain/mothers/LocationFactory.js';

let context: DbTestContext;
let db: Db;
let locationRepository: LocationRepository;
let accesses: LocationAccessRepository;
let invitedEmails: InvitedEmailRepository;
let eventBus: EventBus;

type StagedLocationDeletion = {
  eventName: string;
  aggregateId: string;
  occurredAt: Date;
  payload: {
    locationId: string;
    ownerId: string;
    deletedBy: string;
    occurredAt: string;
  };
};

class ForcedFailure extends Error {}

function deleteLocation(): DeleteLocation {
  return context.container
    .createScope()
    .resolve<DeleteLocation>('deleteLocation');
}

async function stagedEvents(): Promise<StagedLocationDeletion[]> {
  return db.collection<StagedLocationDeletion>('outbox').find().toArray();
}

async function share({ id, userId }: Location): Promise<void> {
  await accesses.create(
    LocationAccessMother.create({ locationId: id, ownerId: userId })
  );
  await invitedEmails.replace(
    InvitedEmailMother.withoutInvitation({ locationId: id, ownerId: userId })
  );
}

async function sharingRecordsOf({ id }: Location): Promise<number> {
  const locationId = toMongoId(id);
  const counts = await Promise.all(
    ['location_accesses', 'location_invited_emails'].map((name) =>
      db.collection(name).countDocuments({ locationId })
    )
  );

  return counts.reduce((total, count) => total + count, 0);
}

describe('DeleteLocationTransaction (integration)', () => {
  beforeAll(async () => {
    context = await createDbTestContext({
      ...gardenAccessComponents(),
      invitedEmailRepository: asClass(MongoInvitedEmailRepository).singleton(),
      deleteLocation: asClass(DeleteLocation).scoped()
    });
    db = context.db;
    await createLocationsCollection(db);
    await createOutboxCollection(db);
    await createSharingCollections(db);

    const { container } = context;
    locationRepository =
      container.resolve<LocationRepository>('locationRepository');
    accesses = container.resolve<LocationAccessRepository>(
      'locationAccessRepository'
    );
    invitedEmails = container.resolve<InvitedEmailRepository>(
      'invitedEmailRepository'
    );
    eventBus = container.resolve<EventBus>('eventBus');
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

  it('soft-deletes the location and stages location.deleted in outbox within the transaction', async () => {
    const location = LocationFactory.domainBase({});
    await locationRepository.create(location);
    await share(location);

    await deleteLocation().execute(location.id, location.userId, 'grower', [
      location.version
    ]);

    const [stored] = await locationRepository.findOwnedByIds(
      [location.id],
      location.userId
    );
    expect(stored?.isDeleted()).toBe(true);
    expect(stored?.status).toBe('deleted');

    await expect(sharingRecordsOf(location)).resolves.toBe(0);

    const staged = await stagedEvents();
    expect(staged).toHaveLength(1);
    expect(staged[0]).toMatchObject({
      eventName: 'location.deleted',
      aggregateId: location.id,
      payload: {
        locationId: location.id,
        ownerId: location.userId,
        deletedBy: 'grower'
      }
    });
  });

  it('keeps the location active and stages nothing when eventBus.publish fails inside unitOfWork.run', async () => {
    const location = LocationFactory.domainBase({});
    await locationRepository.create(location);
    await share(location);

    jest
      .spyOn(eventBus, 'publish')
      .mockRejectedValue(new ForcedFailure('Event bus publish failed'));

    await expect(
      deleteLocation().execute(location.id, location.userId, 'grower', [
        location.version
      ])
    ).rejects.toThrow(ForcedFailure);

    const stored = await locationRepository.findOwnedActiveById(
      location.id,
      location.userId
    );
    expect(stored?.isDeleted()).toBe(false);
    expect(stored?.status).toBe('active');
    expect(stored?.version).toBe(location.version);
    expect(await stagedEvents()).toEqual([]);
    await expect(sharingRecordsOf(location)).resolves.toBe(2);
  });
});
