import {
  down,
  type PartialIndex,
  type PartialIndexCollection,
  type PartialIndexDb,
  up
} from '../../../migrations/scripts/20261206120000-plant-instances-transplant-source-index.js';

const PLANT_INSTANCES = 'plant_instances';
const BY_SOURCE = 'plant_instances_user_transplant_source_idx';

const BY_SOURCE_DEFINITION = {
  name: BY_SOURCE,
  key: { userId: 1, 'transplants.fromBedId': 1 },
  partialFilterExpression: { transplants: { $exists: true } }
} satisfies PartialIndex;

const BY_SOURCE_OPTIONS = {
  name: BY_SOURCE,
  partialFilterExpression: BY_SOURCE_DEFINITION.partialFilterExpression
};

const mongoError = (code: number): Error =>
  Object.assign(new Error(`mongo error ${code}`), { code });

const NAMESPACE_NOT_FOUND = mongoError(26);
const INDEX_NOT_FOUND = mongoError(27);

type FakeCollection = {
  indexes: jest.Mock;
  createIndex: jest.Mock;
  dropIndex: jest.Mock;
  drop: jest.Mock;
};

const buildDb = (existing: PartialIndex[] = []) => {
  const plantInstances: FakeCollection = {
    indexes: jest.fn().mockResolvedValue(existing),
    createIndex: jest.fn().mockResolvedValue('created'),
    dropIndex: jest.fn().mockResolvedValue({}),
    drop: jest.fn().mockResolvedValue(true)
  };
  const collection = jest.fn((name: string): PartialIndexCollection => {
    if (name !== PLANT_INSTANCES)
      throw new Error(`Unexpected collection ${name}`);
    return plantInstances;
  });
  const db: PartialIndexDb = { collection };

  return { db, plantInstances };
};

describe('crops by transplant source index migration', () => {
  describe('up', () => {
    it('creates the partial index of transplanted crops by the beds they left', async () => {
      const { db, plantInstances } = buildDb();

      await up(db);

      expect(plantInstances.createIndex).toHaveBeenCalledWith(
        BY_SOURCE_DEFINITION.key,
        BY_SOURCE_OPTIONS
      );
    });

    it('leaves an identical index alone when it runs again', async () => {
      const { db, plantInstances } = buildDb([BY_SOURCE_DEFINITION]);

      await up(db);

      expect(plantInstances.dropIndex).not.toHaveBeenCalled();
      expect(plantInstances.createIndex).not.toHaveBeenCalled();
    });

    it.each<[string, PartialIndex]>([
      [
        'its key differs',
        {
          ...BY_SOURCE_DEFINITION,
          key: { 'transplants.fromBedId': 1, userId: 1 }
        }
      ],
      [
        'it has no partial filter',
        { name: BY_SOURCE, key: BY_SOURCE_DEFINITION.key }
      ],
      [
        'its partial filter differs',
        {
          ...BY_SOURCE_DEFINITION,
          partialFilterExpression: { transplants: { $type: 'array' } }
        }
      ]
    ])('rebuilds the index when %s', async (_case, existing) => {
      const { db, plantInstances } = buildDb([existing]);

      await up(db);

      expect(plantInstances.dropIndex).toHaveBeenCalledWith(BY_SOURCE);
      expect(plantInstances.createIndex).toHaveBeenCalledWith(
        BY_SOURCE_DEFINITION.key,
        BY_SOURCE_OPTIONS
      );
    });

    it('creates the index on a collection the server does not list yet', async () => {
      const { db, plantInstances } = buildDb();
      plantInstances.indexes.mockRejectedValue(NAMESPACE_NOT_FOUND);

      await up(db);

      expect(plantInstances.createIndex).toHaveBeenCalledTimes(1);
    });

    it('names the collection and index when the index cannot be built', async () => {
      const { db, plantInstances } = buildDb();
      plantInstances.createIndex.mockRejectedValue(new Error('disk full'));

      await expect(up(db)).rejects.toThrow(
        /plant_instances_user_transplant_source_idx on plant_instances: disk full/
      );
    });
  });

  describe('down', () => {
    it('drops the index and keeps the collection', async () => {
      const { db, plantInstances } = buildDb();

      await down(db);

      expect(plantInstances.dropIndex).toHaveBeenCalledWith(BY_SOURCE);
      expect(plantInstances.drop).not.toHaveBeenCalled();
    });

    it.each([
      ['the index is already gone', INDEX_NOT_FOUND],
      ['the collection does not exist', NAMESPACE_NOT_FOUND]
    ])('succeeds when %s', async (_case, error) => {
      const { db, plantInstances } = buildDb();
      plantInstances.dropIndex.mockRejectedValue(error);

      await expect(down(db)).resolves.toBeUndefined();
    });

    it('names the collection and index on an unexpected error', async () => {
      const { db, plantInstances } = buildDb();
      plantInstances.dropIndex.mockRejectedValue(new Error('connection lost'));

      await expect(down(db)).rejects.toThrow(
        /plant_instances_user_transplant_source_idx on plant_instances: connection lost/
      );
    });
  });
});
