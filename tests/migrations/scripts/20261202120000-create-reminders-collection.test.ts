import {
  down,
  type MigrationCollection,
  type MigrationDb,
  type MigrationIndex,
  up
} from '../../../migrations/scripts/20261202120000-create-reminders-collection.js';

const REMINDERS = 'reminders';
const BY_STATUS = 'reminders_userId_status_scheduledDate';
const BY_DAY = 'reminders_userId_scheduledDate';

const BY_STATUS_DEFINITION: MigrationIndex = {
  name: BY_STATUS,
  key: { userId: 1, status: 1, scheduledDate: 1, _id: 1 }
};

const BY_DAY_DEFINITION: MigrationIndex = {
  name: BY_DAY,
  key: { userId: 1, scheduledDate: 1, _id: 1 }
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

const buildDb = (existing: MigrationIndex[] = []) => {
  const reminders: FakeCollection = {
    indexes: jest.fn().mockResolvedValue(existing),
    createIndex: jest.fn().mockResolvedValue('created'),
    dropIndex: jest.fn().mockResolvedValue({}),
    drop: jest.fn().mockResolvedValue(true)
  };
  const collection = jest.fn((name: string): MigrationCollection => {
    if (name !== REMINDERS) throw new Error(`Unexpected collection ${name}`);
    return reminders;
  });
  const createCollection = jest.fn().mockResolvedValue({});
  const db: MigrationDb = { collection, createCollection };

  return { db, createCollection, reminders };
};

describe('reminders collection migration', () => {
  describe('up', () => {
    it('creates the reminders collection', async () => {
      const { db, createCollection } = buildDb();

      await up(db);

      expect(createCollection).toHaveBeenCalledWith(REMINDERS);
    });

    it('creates the agenda index by status and due day', async () => {
      const { db, reminders } = buildDb();

      await up(db);

      expect(reminders.createIndex).toHaveBeenCalledWith(
        BY_STATUS_DEFINITION.key,
        { name: BY_STATUS }
      );
    });

    it('creates the agenda index by due day', async () => {
      const { db, reminders } = buildDb();

      await up(db);

      expect(reminders.createIndex).toHaveBeenCalledWith(
        BY_DAY_DEFINITION.key,
        {
          name: BY_DAY
        }
      );
    });

    it('tolerates a collection that already exists', async () => {
      const { db, createCollection } = buildDb();
      createCollection.mockRejectedValue(NAMESPACE_EXISTS);

      await expect(up(db)).resolves.toBeUndefined();
    });

    it('leaves identical indexes alone when it runs again', async () => {
      const { db, reminders } = buildDb([
        BY_STATUS_DEFINITION,
        BY_DAY_DEFINITION
      ]);

      await up(db);

      expect(reminders.dropIndex).not.toHaveBeenCalled();
      expect(reminders.createIndex).not.toHaveBeenCalled();
    });

    it('rebuilds an index whose key differs', async () => {
      const { db, reminders } = buildDb([
        { name: BY_DAY, key: { userId: 1, scheduledDate: 1 } },
        BY_STATUS_DEFINITION
      ]);

      await up(db);

      expect(reminders.dropIndex).toHaveBeenCalledWith(BY_DAY);
      expect(reminders.createIndex).toHaveBeenCalledWith(
        BY_DAY_DEFINITION.key,
        {
          name: BY_DAY
        }
      );
    });

    it('creates the indexes on a collection the server does not list yet', async () => {
      const { db, reminders } = buildDb();
      reminders.indexes.mockRejectedValue(NAMESPACE_NOT_FOUND);

      await up(db);

      expect(reminders.createIndex).toHaveBeenCalledTimes(2);
    });

    it('names the collection and index when an index cannot be built', async () => {
      const { db, reminders } = buildDb();
      reminders.createIndex.mockRejectedValue(new Error('disk full'));

      await expect(up(db)).rejects.toThrow(
        /reminders_userId_\w+ on reminders: disk full/
      );
    });
  });

  describe('down', () => {
    it('drops both indexes and keeps the collection', async () => {
      const { db, reminders } = buildDb();

      await down(db);

      expect(reminders.dropIndex).toHaveBeenCalledWith(BY_STATUS);
      expect(reminders.dropIndex).toHaveBeenCalledWith(BY_DAY);
      expect(reminders.drop).not.toHaveBeenCalled();
    });

    it.each([
      ['an index is already gone', INDEX_NOT_FOUND],
      ['the collection does not exist', NAMESPACE_NOT_FOUND]
    ])('succeeds when %s', async (_case, error) => {
      const { db, reminders } = buildDb();
      reminders.dropIndex.mockRejectedValue(error);

      await expect(down(db)).resolves.toBeUndefined();
    });

    it('names the collection and index on an unexpected error', async () => {
      const { db, reminders } = buildDb();
      reminders.dropIndex.mockRejectedValue(new Error('connection lost'));

      await expect(down(db)).rejects.toThrow(
        /reminders_userId_\w+ on reminders: connection lost/
      );
    });
  });
});
