import { asClass, asValue } from 'awilix';
import { Collection, type Db } from 'mongodb';

import { up as createSeedLotsCollection } from '../../../../../../migrations/scripts/20261212120000-create-seed-lots-collection.js';
import { createPlantId } from '../../../../../../src/Contexts/Agro/Plants/domain/PlantId.js';
import { randomSeedLotId } from '../../../../../../src/Contexts/Agro/SeedLots/domain/SeedLotId.js';
import { MongoSeedLotRepository } from '../../../../../../src/Contexts/Agro/SeedLots/infrastructure/persistence/MongoSeedLotRepository.js';
import type { MongoSeedLotDocument } from '../../../../../../src/Contexts/Agro/SeedLots/infrastructure/persistence/types/MongoSeedLotDocument.js';
import { seedLotPersistenceMapper } from '../../../../../../src/Contexts/Agro/SeedLots/mappers/seedLotPersistenceMapper.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { DomainConflictException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { Metadata } from '../../../../../../src/Contexts/shared/domain/valueObject/Metadata.js';
import { toMongoId } from '../../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { planOfTheOnlyFind } from '../../../../../shared/infrastructure/persistence/mongo/queryPlan.js';
import { random } from '../../../../shared/fixtures/random.js';
import { SeedLotFactory } from '../../domain/mothers/SeedLotFactory.js';

let context: DbTestContext;
let repository: MongoSeedLotRepository;
let db: Db;

const createdAt = (iso: string): { metadata: Metadata } => ({
  metadata: Metadata.create('ana', new Date(iso))
});

describe('MongoSeedLotRepository', () => {
  beforeAll(async () => {
    context = await createDbTestContext({
      seedLotPersistenceMapper: asValue(seedLotPersistenceMapper),
      seedLotRepository: asClass(MongoSeedLotRepository).singleton()
    });
    db = context.db;
    repository =
      context.container.resolve<MongoSeedLotRepository>('seedLotRepository');
  });

  beforeEach(async () => {
    await context.reset();
    await createSeedLotsCollection(db);
  });

  afterAll(async () => {
    await context.close();
  });

  it('creates a lot and finds it among the live lots', async () => {
    const seedLot = SeedLotFactory.full();

    await repository.create(seedLot);

    const found = await repository.findActiveOfAnyOwnerById(seedLot.id);
    expect(found?.toPrimitives()).toEqual(seedLot.toPrimitives());
  });

  it('answers a conflict when the id is already used', async () => {
    const seedLot = SeedLotFactory.create();
    await repository.create(seedLot);

    await expect(repository.create(seedLot)).rejects.toBeInstanceOf(
      DomainConflictException
    );
  });

  it('lists the owner live lots newest first, by plant and in pages', async () => {
    const userId = randomUserId();
    const lettuce = createPlantId(random.uuid());
    const older = SeedLotFactory.create({
      userId,
      plantId: lettuce,
      ...createdAt('2026-01-01T00:00:00.000Z')
    });
    const newer = SeedLotFactory.create({
      userId,
      plantId: lettuce,
      ...createdAt('2026-02-01T00:00:00.000Z')
    });
    const otherPlant = SeedLotFactory.create({
      userId,
      ...createdAt('2026-01-15T00:00:00.000Z')
    });
    const deleted = SeedLotFactory.deleted({ userId, plantId: lettuce });
    const foreign = SeedLotFactory.create({ plantId: lettuce });
    for (const seedLot of [older, newer, otherPlant, deleted, foreign]) {
      await repository.create(seedLot);
    }

    const firstPage = await repository.listOwned({
      filter: { userId: { eq: userId }, plantId: { eq: lettuce } },
      pagination: { page: 1, limit: 1 }
    });
    const all = await repository.listOwned({
      filter: { userId: { eq: userId } }
    });

    expect(firstPage.data.map((seedLot) => seedLot.id)).toEqual([newer.id]);
    expect(firstPage.pagination.totalItems).toBe(2);
    expect(all.data.map((seedLot) => seedLot.id)).toEqual([
      newer.id,
      otherPlant.id,
      older.id
    ]);
  });

  it('writes only the changed fields, clearing the removed ones', async () => {
    const seedLot = SeedLotFactory.full();
    await repository.create(seedLot);
    const before = seedLot.toPrimitives();
    seedLot.updateDetails(
      { supplier: null, variety: 'Romana' },
      'ana',
      new Date()
    );

    const outcome = await repository.updateWithDiff(
      before,
      seedLot.toPrimitives()
    );

    const stored = await db
      .collection<MongoSeedLotDocument>('seed_lots')
      .findOne({ _id: toMongoId(seedLot.id) });
    expect(outcome).toBe('written');
    expect(stored).not.toHaveProperty('supplier');
    expect(stored).toMatchObject({ variety: 'Romana', version: 1 });
  });

  it('keeps a soft-deleted lot stored', async () => {
    const seedLot = SeedLotFactory.create();
    await repository.create(seedLot);
    const before = seedLot.toPrimitives();
    seedLot.markAsDeleted('ana', new Date());

    await repository.updateWithDiff(before, seedLot.toPrimitives());

    const stored = await db
      .collection<MongoSeedLotDocument>('seed_lots')
      .findOne({ _id: toMongoId(seedLot.id) });
    expect(stored).toMatchObject({ status: 'deleted' });
  });

  it('returns every lot of the owner, deleted ones included, oldest first', async () => {
    const userId = randomUserId();
    const older = SeedLotFactory.deleted({
      userId,
      ...createdAt('2026-01-01T00:00:00.000Z')
    });
    const newer = SeedLotFactory.create({
      userId,
      ...createdAt('2026-02-01T00:00:00.000Z')
    });
    await repository.create(newer);
    await repository.create(older);
    await repository.create(SeedLotFactory.create());

    const lots = await repository.findAllOwnedBy(userId);

    expect(lots.map((seedLot) => seedLot.id)).toEqual([older.id, newer.id]);
  });

  describe('live lots by id', () => {
    it('returns the live owned lots with their plant in one read', async () => {
      const userId = randomUserId();
      const live = SeedLotFactory.create({ userId });
      const deleted = SeedLotFactory.deleted({ userId });
      const foreign = SeedLotFactory.create();
      for (const seedLot of [live, deleted, foreign]) {
        await repository.create(seedLot);
      }

      const found = await repository.findLiveOwnedByIds(
        [live.id, deleted.id, foreign.id],
        userId
      );

      expect(found).toEqual([{ id: live.id, plantId: live.plantId }]);
    });

    it('reads nothing when no id is asked for', async () => {
      expect(await repository.findLiveOwnedByIds([], randomUserId())).toEqual(
        []
      );
    });
  });

  describe('findVarietiesOwnedByIds', () => {
    it('reads the variety of the lots of the owner, deleted ones included', async () => {
      const userId = randomUserId();
      const live = SeedLotFactory.create({ userId, variety: 'Marmande' });
      const deleted = SeedLotFactory.deleted({ userId, variety: 'Raf' });
      const unnamed = SeedLotFactory.create({ userId });
      const foreign = SeedLotFactory.create({ variety: 'Cherokee' });
      for (const seedLot of [live, deleted, unnamed, foreign]) {
        await repository.create(seedLot);
      }

      const varieties = await repository.findVarietiesOwnedByIds(
        [live.id, deleted.id, unnamed.id, foreign.id, randomSeedLotId()],
        userId
      );

      expect(varieties).toEqual(
        new Map([
          [live.id, 'Marmande'],
          [deleted.id, 'Raf']
        ])
      );
    });

    it('makes no query when no id is asked for', async () => {
      const find = jest.spyOn(Collection.prototype, 'find');

      expect(
        await repository.findVarietiesOwnedByIds([], randomUserId())
      ).toEqual(new Map());
      expect(find).not.toHaveBeenCalled();
      find.mockRestore();
    });

    it('reads the lots by their id, never COLLSCAN', async () => {
      const lot = SeedLotFactory.create({ variety: 'Raf' });
      await repository.create(lot);

      const plan = await planOfTheOnlyFind('seed_lots', () =>
        repository.findVarietiesOwnedByIds([lot.id], lot.userId)
      );

      expect(plan.map(({ stage }) => stage)).toContain('IXSCAN');
      expect(plan.map(({ stage }) => stage)).not.toContain('COLLSCAN');
    });
  });

  describe('indexes', () => {
    const seedOwnerLots = async (): Promise<{
      userId: string;
      plantId: string;
    }> => {
      const userId = randomUserId();
      const plantId = createPlantId(random.uuid());
      for (let index = 0; index < 5; index += 1) {
        await repository.create(SeedLotFactory.create({ userId, plantId }));
        await repository.create(SeedLotFactory.create());
      }

      return { userId, plantId };
    };

    it('serves the owner listing from its index', async () => {
      const { userId } = await seedOwnerLots();

      const stages = await planOfTheOnlyFind('seed_lots', () =>
        repository.listOwned({ filter: { userId: { eq: userId } } })
      );

      expect(stages).toContainEqual({
        stage: 'IXSCAN',
        indexName: 'seed_lots_user_created_idx'
      });
      expect(stages.map(({ stage }) => stage)).not.toContain('COLLSCAN');
    });

    it('serves the owner listing by plant from its index', async () => {
      const { userId, plantId } = await seedOwnerLots();

      const stages = await planOfTheOnlyFind('seed_lots', () =>
        repository.listOwned({
          filter: { userId: { eq: userId }, plantId: { eq: plantId } }
        })
      );

      expect(stages).toContainEqual({
        stage: 'IXSCAN',
        indexName: 'seed_lots_user_plant_idx'
      });
      expect(stages.map(({ stage }) => stage)).not.toContain('COLLSCAN');
    });
  });

  describe('lots of any owner', () => {
    it('finds the one of another owner and not a deleted one', async () => {
      const foreign = SeedLotFactory.create();
      const deleted = SeedLotFactory.deleted();
      await repository.create(foreign);
      await repository.create(deleted);

      await expect(
        repository.findActiveOfAnyOwnerById(foreign.id)
      ).resolves.toMatchObject({ id: foreign.id, userId: foreign.userId });
      await expect(
        repository.findActiveOfAnyOwnerById(deleted.id)
      ).resolves.toBeNull();
    });
  });
});
