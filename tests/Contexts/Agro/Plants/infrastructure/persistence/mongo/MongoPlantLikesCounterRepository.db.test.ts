import { asClass } from 'awilix';
import { type Binary, Collection, type Db } from 'mongodb';
import type { PlantLikesCounterRepository } from '../../../../../../../src/Contexts/Agro/Plants/domain/repositories/interfaces/PlantLikesCounterRepository.js';
import { MongoPlantLikesCounterRepository } from '../../../../../../../src/Contexts/Agro/Plants/infrastructure/persistence/mongo/MongoPlantLikesCounterRepository.js';
import type { UnitOfWork } from '../../../../../../../src/Contexts/shared/application/interfaces/index.js';
import { toMongoId } from '../../../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { random } from '../../../../../shared/fixtures/random.js';

describe('MongoPlantLikesCounterRepository (integration)', () => {
  let context: DbTestContext;
  let db: Db;
  let repository: PlantLikesCounterRepository;

  const plantId = '6ba7b810-9dad-11d1-80b4-00c04fd430c2';

  const insertPlant = async (likesCount?: number): Promise<void> => {
    const document: { _id: string | Binary; likesCount?: number } = {
      _id: toMongoId(plantId)
    };
    if (likesCount !== undefined) {
      document.likesCount = likesCount;
    }
    await db
      .collection<{ _id: string | Binary; likesCount?: number }>('plants')
      .insertOne(document);
  };

  const insertPlantWithId = async (
    id: string,
    likesCount?: number
  ): Promise<void> => {
    const document: {
      _id: string | Binary;
      slug: string;
      likesCount?: number;
    } = {
      _id: toMongoId(id),
      slug: `plant-${id}`
    };
    if (likesCount !== undefined) {
      document.likesCount = likesCount;
    }
    await db
      .collection<{ _id: string | Binary; likesCount?: number }>('plants')
      .insertOne(document);
  };

  const storedLikesCount = async (): Promise<number | undefined> => {
    const plant = await db
      .collection<{ _id: string | Binary; likesCount?: number }>('plants')
      .findOne({ _id: toMongoId(plantId) });

    return plant?.likesCount;
  };

  beforeAll(async () => {
    context = await createDbTestContext({
      plantLikesCounterRepository: asClass(
        MongoPlantLikesCounterRepository
      ).singleton()
    });
    db = context.db;
    repository = context.container.resolve<PlantLikesCounterRepository>(
      'plantLikesCounterRepository'
    );
  });

  beforeEach(async () => {
    await context.reset();
  });

  afterAll(async () => {
    await context.close();
  });

  describe('setLikesCount', () => {
    it.each([
      { scenario: 'replaces a stored count', seedCount: 7, count: 2 },
      { scenario: 'stores zero', seedCount: 1, count: 0 },
      {
        scenario: 'stores the count on a plant without the field',
        seedCount: undefined,
        count: 3
      }
    ])('$scenario', async ({ seedCount, count }) => {
      await insertPlant(seedCount);

      await repository.setLikesCount(plantId, count);

      expect(await storedLikesCount()).toBe(count);
    });

    it('stores nothing when its unit of work fails', async () => {
      const failure = new TypeError('claim lost');
      const unitOfWork = context.container.resolve<UnitOfWork>('unitOfWork');
      await insertPlant(7);

      await expect(
        unitOfWork.run(async () => {
          await repository.setLikesCount(plantId, 2);
          throw failure;
        })
      ).rejects.toBe(failure);

      expect(await storedLikesCount()).toBe(7);
    });

    it('creates nothing for a plant that does not exist', async () => {
      await repository.setLikesCount(plantId, 1);

      expect(await storedLikesCount()).toBeUndefined();
      await expect(db.collection('plants').countDocuments()).resolves.toBe(0);
    });
  });

  describe('decrementMany', () => {
    const likesCountOf = async (id: string): Promise<number | undefined> =>
      (
        await db
          .collection<{ _id: string | Binary; likesCount?: number }>('plants')
          .findOne({ _id: toMongoId(id) })
      )?.likesCount;

    it('lowers each listed plant by one, never below zero, and leaves the others alone', async () => {
      const liked = random.uuid();
      const unliked = random.uuid();
      const other = random.uuid();
      await insertPlantWithId(liked, 3);
      await insertPlantWithId(unliked, 0);
      await insertPlantWithId(other, 5);

      await repository.decrementMany([liked, unliked]);

      expect(await likesCountOf(liked)).toBe(2);
      expect(await likesCountOf(unliked)).toBe(0);
      expect(await likesCountOf(other)).toBe(5);
    });

    it('sends nothing to the database for an empty list', async () => {
      const bulkWriteSpy = jest.spyOn(Collection.prototype, 'bulkWrite');

      await repository.decrementMany([]);

      expect(bulkWriteSpy).not.toHaveBeenCalled();
      bulkWriteSpy.mockRestore();
    });
  });

  describe('getLikesCount', () => {
    it.each([
      {
        scenario: 'returns stored likesCount when present',
        seedCount: 7,
        expected: 7
      },
      {
        scenario: 'returns zero when likesCount field does not exist',
        seedCount: undefined,
        expected: 0
      }
    ])('$scenario', async ({ seedCount, expected }) => {
      await insertPlant(seedCount);

      const count = await repository.getLikesCount(plantId);

      expect(count).toBe(expected);
    });

    it('returns zero for a plant that does not exist in storage', async () => {
      const nonExistentPlantId = random.uuid();

      const count = await repository.getLikesCount(nonExistentPlantId);

      expect(count).toBe(0);
    });
  });

  describe('getLikesCounts', () => {
    it('returns counts mapped by plant id for multiple existing plants', async () => {
      const firstId = random.uuid();
      const secondId = random.uuid();
      await insertPlantWithId(firstId, 5);
      await insertPlantWithId(secondId, 12);

      const counts = await repository.getLikesCounts([firstId, secondId]);

      expect(counts.get(firstId)).toBe(5);
      expect(counts.get(secondId)).toBe(12);
    });

    it('returns zero for missing documents or plants without likesCount field', async () => {
      const existingWithoutLikes = random.uuid();
      const nonExistentId = random.uuid();
      await insertPlantWithId(existingWithoutLikes);

      const counts = await repository.getLikesCounts([
        existingWithoutLikes,
        nonExistentId
      ]);

      expect(counts.get(existingWithoutLikes)).toBe(0);
      expect(counts.get(nonExistentId)).toBeUndefined();
    });

    it.each([
      {
        scenario: 'empty input array',
        ids: [] as string[]
      },
      {
        scenario: 'input array with invalid UUIDs only',
        ids: ['not-a-uuid', 'invalid']
      }
    ])('returns an empty map for $scenario', async ({ ids }) => {
      const counts = await repository.getLikesCounts(ids);

      expect(counts.size).toBe(0);
    });
  });
});
