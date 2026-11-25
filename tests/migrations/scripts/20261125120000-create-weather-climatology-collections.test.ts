import {
  down,
  type MigrationCollection,
  type MigrationDb,
  type MigrationIndex,
  up
} from '../../../migrations/scripts/20261125120000-create-weather-climatology-collections.js';

const SPENDING = 'weather_archive_spending';
const CLIMATOLOGY = 'weather_climatology';
const TTL_INDEX = 'weather_archive_spending_at_ttl';

const TTL_DEFINITION: MigrationIndex = {
  name: TTL_INDEX,
  key: { at: 1 },
  expireAfterSeconds: 90_000
};

const mongoError = (code: number): Error =>
  Object.assign(new Error(`mongo error ${code}`), { code });

const NAMESPACE_NOT_FOUND = mongoError(26);
const INDEX_NOT_FOUND = mongoError(27);
const NAMESPACE_EXISTS = mongoError(48);

type FakeCollection = {
  indexes: jest.Mock;
  createIndex: jest.Mock;
  dropIndex: jest.Mock;
  drop: jest.Mock;
};

const fakeCollection = (existing: MigrationIndex[] = []): FakeCollection => ({
  indexes: jest.fn().mockResolvedValue(existing),
  createIndex: jest.fn().mockResolvedValue(TTL_INDEX),
  dropIndex: jest.fn().mockResolvedValue({}),
  drop: jest.fn().mockResolvedValue(true)
});

const buildDb = (existingTtl: MigrationIndex[] = []) => {
  const collections: Record<string, FakeCollection> = {
    [SPENDING]: fakeCollection(existingTtl),
    [CLIMATOLOGY]: fakeCollection()
  };
  const collection = jest.fn((name: string): MigrationCollection => {
    const found = collections[name];
    if (found === undefined) throw new Error(`Unexpected collection ${name}`);
    return found;
  });
  const createCollection = jest.fn().mockResolvedValue({});
  const db: MigrationDb = { collection, createCollection };

  return {
    db,
    createCollection,
    spending: collections[SPENDING] as FakeCollection,
    climatology: collections[CLIMATOLOGY] as FakeCollection
  };
};

describe('weather climatology collections migration', () => {
  describe('up', () => {
    it('creates the spending ledger and the climatology collections', async () => {
      const { db, createCollection } = buildDb();

      await up(db);

      expect(createCollection).toHaveBeenCalledWith(SPENDING);
      expect(createCollection).toHaveBeenCalledWith(CLIMATOLOGY);
    });

    it('expires spending entries 25 hours after they were recorded', async () => {
      const { db, spending } = buildDb();

      await up(db);

      expect(spending.createIndex).toHaveBeenCalledWith(
        { at: 1 },
        { name: TTL_INDEX, expireAfterSeconds: 90_000 }
      );
    });

    it('adds no index to the climatology collection beyond its primary key', async () => {
      const { db, climatology } = buildDb();

      await up(db);

      expect(climatology.createIndex).not.toHaveBeenCalled();
    });

    it('tolerates collections that already exist', async () => {
      const { db, createCollection } = buildDb();
      createCollection.mockRejectedValue(NAMESPACE_EXISTS);

      await expect(up(db)).resolves.toBeUndefined();
    });

    it('rethrows an unexpected error while creating a collection', async () => {
      const { db, createCollection } = buildDb();
      createCollection.mockRejectedValue(new Error('not authorized'));

      await expect(up(db)).rejects.toThrow('not authorized');
    });

    it('leaves an identical index alone', async () => {
      const { db, spending } = buildDb([TTL_DEFINITION]);

      await up(db);

      expect(spending.dropIndex).not.toHaveBeenCalled();
      expect(spending.createIndex).not.toHaveBeenCalled();
    });

    it.each([
      ['its key', { ...TTL_DEFINITION, key: { at: -1 } }],
      ['its uniqueness', { ...TTL_DEFINITION, unique: true }],
      ['its expiry', { ...TTL_DEFINITION, expireAfterSeconds: 3_600 }],
      ['the presence of an expiry', { name: TTL_INDEX, key: { at: 1 } }]
    ])(
      'rebuilds the ledger index when %s differs',
      async (_difference, existing) => {
        const { db, spending } = buildDb([existing]);

        await up(db);

        expect(spending.dropIndex).toHaveBeenCalledWith(TTL_INDEX);
        expect(spending.createIndex).toHaveBeenCalledWith(
          { at: 1 },
          { name: TTL_INDEX, expireAfterSeconds: 90_000 }
        );
      }
    );

    it('creates the index on a collection the server does not list yet', async () => {
      const { db, spending } = buildDb();
      spending.indexes.mockRejectedValue(NAMESPACE_NOT_FOUND);

      await up(db);

      expect(spending.createIndex).toHaveBeenCalledTimes(1);
    });
  });

  describe('down', () => {
    it('drops both collections', async () => {
      const { db, spending, climatology } = buildDb();

      await down(db);

      expect(spending.dropIndex).toHaveBeenCalledWith(TTL_INDEX);
      expect(spending.drop).toHaveBeenCalledTimes(1);
      expect(climatology.drop).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['the index is already gone', INDEX_NOT_FOUND],
      ['the collection does not exist', NAMESPACE_NOT_FOUND]
    ])('succeeds when %s', async (_case, error) => {
      const { db, spending, climatology } = buildDb();
      spending.dropIndex.mockRejectedValue(error);
      climatology.drop.mockRejectedValue(NAMESPACE_NOT_FOUND);

      await expect(down(db)).resolves.toBeUndefined();
    });

    it('rethrows unexpected errors on rollback', async () => {
      const { db, climatology } = buildDb();
      climatology.drop.mockRejectedValue(new Error('connection lost'));

      await expect(down(db)).rejects.toThrow('connection lost');
    });
  });
});
