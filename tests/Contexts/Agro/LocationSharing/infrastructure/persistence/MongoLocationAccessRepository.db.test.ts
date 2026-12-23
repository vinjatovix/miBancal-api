import { asClass } from 'awilix';

import { up as createSharingCollections } from '../../../../../../migrations/scripts/20261223120000-create-location-sharing-collections.js';
import { randomLocationId } from '../../../../../../src/Contexts/Agro/Locations/domain/LocationId.js';
import { createLocationAccessId } from '../../../../../../src/Contexts/Agro/LocationSharing/domain/LocationAccessId.js';
import { MongoLocationAccessRepository } from '../../../../../../src/Contexts/Agro/LocationSharing/infrastructure/persistence/MongoLocationAccessRepository.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { DomainConflictException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { planOfTheOnlyFind } from '../../../../../shared/infrastructure/persistence/mongo/queryPlan.js';
import { LocationAccessMother } from '../../domain/mothers/LocationAccessMother.js';

const COLLECTION = 'location_accesses';
const FIRST_ID = createLocationAccessId('018f0000-0000-7000-8000-000000000001');
const SECOND_ID = createLocationAccessId(
  '018f0000-0000-7000-8000-000000000002'
);

describe('MongoLocationAccessRepository', () => {
  let context: DbTestContext;
  let repository: MongoLocationAccessRepository;

  beforeAll(async () => {
    context = await createDbTestContext({
      locationAccessRepository: asClass(
        MongoLocationAccessRepository
      ).singleton()
    });
    await createSharingCollections(context.db);
    repository = context.container.resolve('locationAccessRepository');
  });

  beforeEach(async () => {
    await context.reset();
  });

  afterAll(async () => {
    await context.close();
  });

  it('finds a stored access by its editor and location', async () => {
    const access = LocationAccessMother.create();
    await repository.create(access);

    const found = await repository.findByEditorAndLocation(
      access.editorId,
      access.locationId
    );

    expect(found).toEqual(access);
  });

  it('refuses a second access of the same editor to the same location', async () => {
    const access = LocationAccessMother.create();
    await repository.create(access);

    await expect(
      repository.create(
        LocationAccessMother.create({
          locationId: access.locationId,
          ownerId: access.ownerId,
          editorId: access.editorId
        })
      )
    ).rejects.toThrow(DomainConflictException);

    await expect(repository.countByLocation(access.locationId)).resolves.toBe(
      1
    );
  });

  it('finds the accesses of an editor among the named locations only', async () => {
    const editorId = randomUserId();
    const named = LocationAccessMother.create({ editorId });
    const unnamed = LocationAccessMother.create({ editorId });
    const ofAnother = LocationAccessMother.create();
    for (const access of [named, unnamed, ofAnother]) {
      await repository.create(access);
    }

    const found = await repository.findByEditorAndLocations(editorId, [
      named.locationId,
      ofAnother.locationId
    ]);

    expect(found.map(({ id }) => id)).toEqual([named.id]);
    await expect(
      repository.findByEditorAndLocations(editorId, [])
    ).resolves.toEqual([]);
  });

  it('tells whether an editor works in any location of an owner', async () => {
    const access = LocationAccessMother.create();
    await repository.create(access);

    await expect(
      repository.hasAccessToAnyLocationOf(access.editorId, access.ownerId)
    ).resolves.toBe(true);
    await expect(
      repository.hasAccessToAnyLocationOf(access.editorId, randomUserId())
    ).resolves.toBe(false);
    await expect(
      repository.hasAccessToAnyLocationOf(randomUserId(), access.ownerId)
    ).resolves.toBe(false);
  });

  it('lists the editors of a location oldest first, the id breaking ties, in pages', async () => {
    const locationId = randomLocationId();
    const ownerId = randomUserId();
    const same = new Date('2026-12-02T00:00:00.000Z');
    const newest = LocationAccessMother.create({
      locationId,
      ownerId,
      since: new Date('2026-12-03T00:00:00.000Z')
    });
    const second = LocationAccessMother.create({
      id: SECOND_ID,
      locationId,
      ownerId,
      since: same
    });
    const first = LocationAccessMother.create({
      id: FIRST_ID,
      locationId,
      ownerId,
      since: same
    });
    for (const access of [newest, second, first]) {
      await repository.create(access);
    }
    await repository.create(LocationAccessMother.create({ ownerId }));

    const page = await repository.listByLocation(locationId, {
      page: 1,
      limit: 2
    });
    const all = await repository.findAllByLocation(locationId);

    expect(page.data.map(({ id }) => id)).toEqual([first.id, second.id]);
    expect(page.pagination).toMatchObject({ totalItems: 3, totalPages: 2 });
    expect(all.map(({ id }) => id)).toEqual([first.id, second.id, newest.id]);
  });

  it('ends an access by its id only in its own location', async () => {
    const access = LocationAccessMother.create();
    await repository.create(access);

    await expect(
      repository.deleteByIdAndLocation(access.id, randomLocationId())
    ).resolves.toBeNull();
    await expect(
      repository.deleteByIdAndLocation(access.id, access.locationId)
    ).resolves.toEqual(access);
    await expect(repository.findAllByEditor(access.editorId)).resolves.toEqual(
      []
    );
  });

  it('ends the access of an editor once', async () => {
    const access = LocationAccessMother.create();
    await repository.create(access);

    await expect(
      repository.deleteByEditorAndLocation(access.editorId, access.locationId)
    ).resolves.toEqual(access);
    await expect(
      repository.deleteByEditorAndLocation(access.editorId, access.locationId)
    ).resolves.toBeNull();
  });

  it('ends every access of a location and keeps the others', async () => {
    const locationId = randomLocationId();
    const kept = LocationAccessMother.create();
    await repository.create(LocationAccessMother.create({ locationId }));
    await repository.create(LocationAccessMother.create({ locationId }));
    await repository.create(kept);

    await expect(repository.deleteAllByLocation(locationId)).resolves.toBe(2);
    await expect(repository.countByLocation(kept.locationId)).resolves.toBe(1);
  });

  it('takes part in the active unit of work', async () => {
    const access = LocationAccessMother.create();
    const failure = new DomainConflictException('the unit fails');

    await expect(
      context.container.resolve('unitOfWork').run(async () => {
        await repository.create(access);
        throw failure;
      })
    ).rejects.toThrow(failure);

    await expect(repository.countByLocation(access.locationId)).resolves.toBe(
      0
    );
  });

  it('keeps the accesses of a location when the unit of work that ended them fails', async () => {
    const access = LocationAccessMother.create();
    const failure = new DomainConflictException('the unit fails');
    await repository.create(access);

    await expect(
      context.container.resolve('unitOfWork').run(async () => {
        await repository.deleteAllByLocation(access.locationId);
        throw failure;
      })
    ).rejects.toThrow(failure);

    await expect(repository.countByLocation(access.locationId)).resolves.toBe(
      1
    );
  });

  it('reads the accesses to every location of an owner, oldest first', async () => {
    const ownerId = randomUserId();
    const newer = LocationAccessMother.create({
      ownerId,
      since: new Date('2026-12-24T10:00:00.000Z')
    });
    const older = LocationAccessMother.create({ ownerId });
    await repository.create(newer);
    await repository.create(older);
    await repository.create(LocationAccessMother.create());

    await expect(repository.findAllByOwner(ownerId)).resolves.toEqual([
      older,
      newer
    ]);
  });

  it.each<[string, () => Promise<unknown>]>([
    ['an editor', () => repository.findAllByEditor(randomUserId())],
    ['an owner', () => repository.findAllByOwner(randomUserId())]
  ])('reads the accesses of %s through an index', async (_who, read) => {
    const stages = await planOfTheOnlyFind(COLLECTION, read);

    expect(stages.map(({ stage }) => stage)).not.toContain('COLLSCAN');
  });
});
