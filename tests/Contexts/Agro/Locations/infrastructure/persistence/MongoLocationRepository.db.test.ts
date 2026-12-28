import { asClass, asValue } from 'awilix';
import type { Db } from 'mongodb';

import { up as createLocationsCollection } from '../../../../../../migrations/scripts/20261102000000-create-locations-collection.js';
import {
  createLocationId,
  randomLocationId
} from '../../../../../../src/Contexts/Agro/Locations/domain/LocationId.js';
import type { LocationRepository } from '../../../../../../src/Contexts/Agro/Locations/domain/repositories/interfaces/LocationRepository.js';
import { MongoLocationRepository } from '../../../../../../src/Contexts/Agro/Locations/infrastructure/persistence/MongoLocationRepository.js';
import { locationDomainMapper } from '../../../../../../src/Contexts/Agro/Locations/mappers/locationDomainMapper.js';
import { locationPersistenceMapper } from '../../../../../../src/Contexts/Agro/Locations/mappers/locationPersistenceMapper.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { DomainConflictException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { toMongoId } from '../../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { planOfTheOnlyFind } from '../../../../../shared/infrastructure/persistence/mongo/queryPlan.js';
import { LocationFactory } from '../../domain/mothers/LocationFactory.js';

let context: DbTestContext;
let repository: LocationRepository;
let db: Db;

const getStageNames = (plan: Record<string, unknown>): string[] => {
  const stages: string[] = [];
  const traverse = (node: unknown): void => {
    if (!node || typeof node !== 'object') return;
    const obj = node as Record<string, unknown>;
    if (typeof obj.stage === 'string') stages.push(obj.stage);
    if (obj.inputStage) traverse(obj.inputStage);
    if (Array.isArray(obj.inputStages)) obj.inputStages.forEach(traverse);
  };
  traverse(plan);
  return stages;
};

describe('MongoLocationRepository', () => {
  beforeAll(async () => {
    context = await createDbTestContext({
      locationPersistenceMapper: asValue(locationPersistenceMapper),
      locationRepository: asClass(MongoLocationRepository).singleton()
    });
    db = context.db;
    await createLocationsCollection(db);
    repository =
      context.container.resolve<LocationRepository>('locationRepository');
  });

  beforeEach(async () => {
    await context.reset();
  });

  afterAll(async () => {
    await context.close();
  });

  describe('create and uniqueness', () => {
    it('creates a location and finds it owned and active', async () => {
      const location = LocationFactory.domainBase({});

      await repository.create(location);

      const found = await repository.findOwnedActiveById(
        location.id,
        location.userId
      );
      expect(found?.id).toBe(location.id);
    });

    it('finds active locations by IDs for owner and ignores deleted or foreign locations', async () => {
      const userId = randomUserId();
      const otherUserId = randomUserId();
      const loc1 = LocationFactory.domainBase({ userId, name: 'Parcela 1' });
      const loc2 = LocationFactory.domainBase({ userId, name: 'Parcela 2' });
      const locDeleted = LocationFactory.domainBase({
        userId,
        name: 'Parcela Borrada'
      });
      const locOtherUser = LocationFactory.domainBase({
        userId: otherUserId,
        name: 'Parcela Ajena'
      });

      await repository.create(loc1);
      await repository.create(loc2);
      await repository.create(locDeleted);
      await repository.create(locOtherUser);

      const before = locationDomainMapper.toPrimitives(locDeleted);
      locDeleted.markAsDeleted('tester', new Date());
      await repository.updateWithDiff(
        before,
        locationDomainMapper.toPrimitives(locDeleted)
      );

      const results = await repository.findActiveByIdsForOwner(
        [
          loc1.id,
          loc2.id,
          locDeleted.id,
          locOtherUser.id,
          '00000000-0000-4000-8000-000000000000'
        ],
        userId
      );

      expect(
        results.map((l) => l.id).sort((a, b) => a.localeCompare(b))
      ).toEqual([loc1.id, loc2.id].sort((a, b) => a.localeCompare(b)));
    });

    it('returns empty array when findActiveByIdsForOwner receives empty IDs array', async () => {
      const results = await repository.findActiveByIdsForOwner(
        [],
        randomUserId()
      );

      expect(results).toEqual([]);
    });

    it('rejects a duplicate active name for the same owner', async () => {
      const userId = randomUserId();
      const first = LocationFactory.domainBase({ userId, name: 'Huerto' });
      const second = LocationFactory.domainBase({ userId, name: 'huerto' });
      await repository.create(first);

      await expect(repository.create(second)).rejects.toBeInstanceOf(
        DomainConflictException
      );
    });

    it('allows the same name for a different owner', async () => {
      const first = LocationFactory.domainBase({ name: 'Huerto' });
      const second = LocationFactory.domainBase({ name: 'Huerto' });
      await repository.create(first);

      await expect(repository.create(second)).resolves.toBeUndefined();
    });

    it('reuses the name after the original is soft-deleted', async () => {
      const userId = randomUserId();
      const first = LocationFactory.domainBase({ userId, name: 'Huerto' });
      await repository.create(first);

      const before = locationDomainMapper.toPrimitives(first);
      first.markAsDeleted('gardener', new Date());
      await repository.updateWithDiff(
        before,
        locationDomainMapper.toPrimitives(first)
      );

      const second = LocationFactory.domainBase({ userId, name: 'Huerto' });

      await expect(repository.create(second)).resolves.toBeUndefined();
    });
  });

  describe('findActiveByNameForOwner (collation equality)', () => {
    it('matches case/accent-insensitively', async () => {
      const userId = randomUserId();
      const location = LocationFactory.domainBase({
        userId,
        name: 'Jardín Norte'
      });
      await repository.create(location);

      const found = await repository.findActiveByNameForOwner(
        userId,
        'jardin norte'
      );

      expect(found?.id).toBe(location.id);
    });

    it('returns null for a different owner with the same name', async () => {
      const location = LocationFactory.domainBase({ name: 'Huerto' });
      await repository.create(location);

      const found = await repository.findActiveByNameForOwner(
        randomUserId(),
        'Huerto'
      );

      expect(found).toBeNull();
    });
  });

  describe('owner isolation', () => {
    it('findOwnedActiveById never returns a non-owned location', async () => {
      const location = LocationFactory.domainBase({});
      await repository.create(location);

      const found = await repository.findOwnedActiveById(
        location.id,
        randomUserId()
      );

      expect(found).toBeNull();
    });
  });

  describe('findOwnedByIds', () => {
    it("returns the owner's active and deleted locations among the ids", async () => {
      const userId = randomUserId();
      const active = LocationFactory.domainBase({
        userId,
        name: LocationFactory.randomName()
      });
      const deleted = LocationFactory.deleted({
        userId,
        name: LocationFactory.randomName()
      });
      const unrelated = LocationFactory.domainBase({
        userId,
        name: LocationFactory.randomName()
      });
      for (const location of [active, deleted, unrelated]) {
        await repository.create(location);
      }

      const found = await repository.findOwnedByIds(
        [active.id, deleted.id],
        userId
      );

      expect(found.map((location) => location.id)).toHaveLength(2);
      expect(found.map((location) => location.id)).toEqual(
        expect.arrayContaining([active.id, deleted.id])
      );
    });

    it('skips unknown ids and locations of another user', async () => {
      const userId = randomUserId();
      const own = LocationFactory.domainBase({
        userId,
        name: LocationFactory.randomName()
      });
      const foreign = LocationFactory.domainBase({});
      for (const location of [own, foreign]) {
        await repository.create(location);
      }

      const found = await repository.findOwnedByIds(
        [own.id, foreign.id, LocationFactory.domainBase({}).id],
        userId
      );

      expect(found.map((location) => location.id)).toEqual([own.id]);
    });

    it('reads what its unit of work has written', async () => {
      const location = LocationFactory.domainBase({});

      const found = await context.container
        .resolve('unitOfWork')
        .run(async () => {
          await repository.create(location);
          return repository.findOwnedByIds([location.id], location.userId);
        });

      expect(found.map(({ id }) => id)).toEqual([location.id]);
    });

    it('returns an empty list for no ids', async () => {
      await expect(
        repository.findOwnedByIds([], randomUserId())
      ).resolves.toEqual([]);
    });
  });

  describe('findAllOwnedBy', () => {
    it("returns every location of the owner, deleted ones included, and none of another user's", async () => {
      const userId = randomUserId();
      const active = LocationFactory.domainBase({
        userId,
        name: LocationFactory.randomName()
      });
      const deleted = LocationFactory.deleted({
        userId,
        name: LocationFactory.randomName()
      });
      const foreign = LocationFactory.domainBase({});
      for (const location of [active, deleted, foreign]) {
        await repository.create(location);
      }

      const found = await repository.findAllOwnedBy(userId);

      expect(
        found.map((location) => location.id).sort((a, b) => a.localeCompare(b))
      ).toEqual([active.id, deleted.id].sort((a, b) => a.localeCompare(b)));
    });

    it('returns an empty list for a user who owns no location', async () => {
      await repository.create(LocationFactory.domainBase({}));

      await expect(repository.findAllOwnedBy(randomUserId())).resolves.toEqual(
        []
      );
    });
  });

  describe('query index execution analysis', () => {
    it('reads locations by id through an index, never COLLSCAN', async () => {
      const userId = randomUserId();
      const locations = [
        LocationFactory.domainBase({
          userId,
          name: LocationFactory.randomName()
        }),
        LocationFactory.domainBase({
          userId,
          name: LocationFactory.randomName()
        })
      ];
      for (const location of locations) {
        await repository.create(location);
      }

      const stages = await planOfTheOnlyFind('locations', () =>
        repository.findOwnedByIds(
          locations.map((location) => location.id),
          userId
        )
      );

      const stageNames = stages.map(({ stage }) => stage);

      expect(stageNames).toContain('IXSCAN');
      expect(stageNames).not.toContain('COLLSCAN');
    });

    it('uses the owner/status index for owner listing, never COLLSCAN', async () => {
      const location = LocationFactory.domainBase({});
      await repository.create(location);

      const explain = (await db
        .collection('locations')
        .find({
          userId: (await db.collection('locations').findOne({}))?.userId,
          status: { $ne: 'deleted' }
        })
        .explain('executionStats')) as Record<string, unknown>;

      const stages = getStageNames(
        (explain.executionStats as Record<string, unknown>)
          ?.executionStages as Record<string, unknown>
      );

      expect(stages).toContain('IXSCAN');
      expect(stages).not.toContain('COLLSCAN');
    });

    it('uses the owner/name unique index for the name lookup, never COLLSCAN', async () => {
      const location = LocationFactory.domainBase({ name: 'Huerto' });
      await repository.create(location);

      const explain = (await db
        .collection('locations')
        .find({
          userId: toMongoId(location.userId),
          name: 'Huerto',
          status: { $ne: 'deleted' }
        })
        .collation({ locale: 'es', strength: 1 })
        .explain('executionStats')) as Record<string, unknown>;

      const stages = getStageNames(
        (explain.executionStats as Record<string, unknown>)
          ?.executionStages as Record<string, unknown>
      );

      expect(stages).toContain('IXSCAN');
      expect(stages).not.toContain('COLLSCAN');
    });
  });

  describe('updateWithDiff', () => {
    it('applies the diff and bumps the stored version', async () => {
      const location = LocationFactory.domainBase({
        latitude: 40.4168,
        longitude: -3.7038
      });
      await repository.create(location);

      const before = locationDomainMapper.toPrimitives(location);
      location.updateCoordinates(
        { latitude: 41.3879, longitude: 2.1699 },
        'gardener',
        new Date()
      );
      const after = locationDomainMapper.toPrimitives(location);

      const outcome = await repository.updateWithDiff(before, after);

      expect(outcome).toBe('written');
      const stored = await repository.findOwnedActiveById(
        location.id,
        location.userId
      );
      expect(stored?.latitude).toBe(41.3879);
      expect(stored?.longitude).toBe(2.1699);
      expect(stored?.version).toBe(1);
    });

    it('returns unchanged when nothing was modified', async () => {
      const location = LocationFactory.domainBase({});
      await repository.create(location);
      const primitives = locationDomainMapper.toPrimitives(location);

      const outcome = await repository.updateWithDiff(primitives, primitives);

      expect(outcome).toBe('unchanged');
    });
  });

  describe('conditionalIncrementVersion', () => {
    it('bumps the stored version when it matches', async () => {
      const location = LocationFactory.domainBase({});
      await repository.create(location);

      await repository.conditionalIncrementVersion(location.id, 0);

      const stored = await repository.findOwnedActiveById(
        location.id,
        location.userId
      );
      expect(stored?.version).toBe(1);
    });

    it('reports a location changed concurrently with a stable conflict type', async () => {
      const location = LocationFactory.domainBase({});
      await repository.create(location);

      const rejection = await repository
        .conditionalIncrementVersion(location.id, 99)
        .catch((error: unknown) => error);

      expect(rejection).toBeInstanceOf(DomainConflictException);
      expect(rejection).toMatchObject({
        errors: {
          conflictType: 'concurrentModification',
          locationId: location.id
        }
      });
    });
  });

  describe('reserveSharingGuard', () => {
    it('matches only an active location of that owner', async () => {
      const location = LocationFactory.domainBase();
      const deleted = LocationFactory.deleted();
      await repository.create(location);
      await repository.create(deleted);

      await expect(
        repository.reserveSharingGuard(location.id, location.userId)
      ).resolves.toBe(true);
      await expect(
        repository.reserveSharingGuard(location.id, randomUserId())
      ).resolves.toBe(false);
      await expect(
        repository.reserveSharingGuard(deleted.id, deleted.userId)
      ).resolves.toBe(false);
    });

    it('changes nothing that a reader of the location sees', async () => {
      const location = LocationFactory.domainBase();
      await repository.create(location);

      await repository.reserveSharingGuard(location.id, location.userId);

      await expect(
        repository.findOwnedActiveById(location.id, location.userId)
      ).resolves.toEqual(location);
    });

    it('is undone with its unit of work', async () => {
      const location = LocationFactory.domainBase();
      await repository.create(location);

      await expect(
        context.container.resolve('unitOfWork').run(async () => {
          await repository.reserveSharingGuard(location.id, location.userId);
          throw new TypeError('no commit');
        })
      ).rejects.toThrow(TypeError);

      const stored = await db
        .collection('locations')
        .findOne({ name: location.name });
      expect(stored).not.toHaveProperty('sharingRevision');
    });
  });

  describe('locations of any owner', () => {
    it('finds the one of another owner and not a deleted one', async () => {
      const foreign = LocationFactory.domainBase();
      const deleted = LocationFactory.deleted();
      await repository.create(foreign);
      await repository.create(deleted);

      await expect(
        repository.findActiveOfAnyOwnerById(foreign.id)
      ).resolves.toMatchObject({ id: foreign.id, userId: foreign.userId });
      await expect(
        repository.findActiveOfAnyOwnerById(deleted.id)
      ).resolves.toBeNull();
      const found = await repository.findActiveOfAnyOwnerByIds([
        foreign.id,
        foreign.id,
        deleted.id
      ]);
      expect(found.map(({ id }) => id)).toEqual([foreign.id]);
      await expect(repository.findActiveOfAnyOwnerByIds([])).resolves.toEqual(
        []
      );
    });
  });

  describe('own and shared locations in one list', () => {
    it('sorts both together ignoring case, the id breaking ties, in pages, and leaves out everything else', async () => {
      const userId = randomUserId();
      const own = LocationFactory.domainBase({
        id: createLocationId('018f0000-0000-7000-8000-000000000002'),
        userId,
        name: 'Bancales'
      });
      const shared = LocationFactory.domainBase({ name: 'almendros' });
      const lowerId = LocationFactory.domainBase({
        id: createLocationId('018f0000-0000-7000-8000-000000000001'),
        name: 'Bancales'
      });
      const higherId = LocationFactory.domainBase({
        id: createLocationId('018f0000-0000-7000-8000-000000000003'),
        name: 'Bancales'
      });
      const unshared = LocationFactory.domainBase({ userId: shared.userId });
      const deleted = LocationFactory.deleted();
      for (const location of [
        own,
        shared,
        higherId,
        lowerId,
        unshared,
        deleted
      ]) {
        await repository.create(location);
      }
      const sharedIds = [shared.id, lowerId.id, higherId.id, deleted.id];

      const first = await repository.listOwnedOrShared(userId, sharedIds, {
        sort: { name: 'asc' },
        pagination: { page: 1, limit: 2 }
      });
      const second = await repository.listOwnedOrShared(userId, sharedIds, {
        sort: { name: 'asc' },
        pagination: { page: 2, limit: 2 }
      });

      expect(first.pagination).toMatchObject({ totalItems: 4, totalPages: 2 });
      expect(first.data.map(({ id }) => id)).toEqual([shared.id, lowerId.id]);
      expect(second.data.map(({ id }) => id)).toEqual([own.id, higherId.id]);
    });

    it('finds all of them at once, by name ignoring case and accents, beyond the size of a page', async () => {
      const shared = LocationFactory.domainBase({ name: 'invernadero' });
      const unshared = LocationFactory.domainBase({ name: 'invernal' });
      await repository.create(shared);
      await repository.create(unshared);
      const userId = randomUserId();
      const names = [
        'zanja',
        'ébano',
        'Huerta',
        ...Array.from(
          { length: 27 },
          (_value, index) => `parcela ${index + 10}`
        )
      ];
      for (const name of names) {
        await repository.create(LocationFactory.domainBase({ userId, name }));
      }
      await repository.create(
        LocationFactory.deleted({ userId, name: 'acequia' })
      );

      const found = await repository.findAllOwnedOrShared(userId, [shared.id]);

      expect(found).toHaveLength(names.length + 1);
      expect(found.slice(0, 3).map(({ name }) => name)).toEqual([
        'ébano',
        'Huerta',
        'invernadero'
      ]);
      expect(found.at(-1)?.name).toBe('zanja');
    });

    it('reads through indexes', async () => {
      const paged = await planOfTheOnlyFind('locations', () =>
        repository.listOwnedOrShared(randomUserId(), [randomLocationId()])
      );
      const whole = await planOfTheOnlyFind('locations', () =>
        repository.findAllOwnedOrShared(randomUserId(), [randomLocationId()])
      );

      for (const plan of [paged, whole]) {
        expect(plan.map(({ stage }) => stage)).not.toContain('COLLSCAN');
      }
    });
  });
});
