import {
  down,
  type MigrationCollection,
  type MigrationDb,
  up
} from '../../../migrations/scripts/20261117120000-create-beds-soft-deleted-index.js';

const mongoError = (code: number): Error =>
  Object.assign(new Error(`mongo error ${code}`), { code });

const NAMESPACE_NOT_FOUND = mongoError(26);
const INDEX_NOT_FOUND = mongoError(27);

type FakeCollection = {
  createIndex: jest.Mock;
  dropIndex: jest.Mock;
};

const buildDb = () => {
  const beds: FakeCollection = {
    createIndex: jest.fn().mockResolvedValue('beds_soft_deleted_deletedAt'),
    dropIndex: jest.fn().mockResolvedValue({})
  };

  const collection = jest.fn((name: string): MigrationCollection => {
    if (name === 'beds') return beds;
    throw new Error(`Unexpected collection ${name}`);
  });

  const db: MigrationDb = { collection };

  return { db, beds, collection };
};

describe('soft-deleted beds index migration', () => {
  describe('up', () => {
    it('indexes the deletion instant of soft-deleted beds only', async () => {
      const { db, beds, collection } = buildDb();

      await up(db);

      expect(collection).toHaveBeenCalledWith('beds');
      expect(beds.createIndex).toHaveBeenCalledWith(
        { deletedAt: 1 },
        {
          name: 'beds_soft_deleted_deletedAt',
          partialFilterExpression: { deleted: true }
        }
      );
    });

    it('wraps and rethrows errors when index creation fails', async () => {
      const { db, beds } = buildDb();
      beds.createIndex.mockRejectedValue(new Error('disk full'));

      await expect(up(db)).rejects.toThrow(
        'Cannot create index beds_soft_deleted_deletedAt on beds: disk full'
      );
    });
  });

  describe('down', () => {
    it('drops the index', async () => {
      const { db, beds } = buildDb();

      await down(db);

      expect(beds.dropIndex).toHaveBeenCalledWith(
        'beds_soft_deleted_deletedAt'
      );
    });

    it.each([
      ['the index is already gone', INDEX_NOT_FOUND],
      ['the collection does not exist', NAMESPACE_NOT_FOUND]
    ])('succeeds when %s', async (_case, error) => {
      const { db, beds } = buildDb();
      beds.dropIndex.mockRejectedValue(error);

      await expect(down(db)).resolves.toBeUndefined();
    });

    it('rethrows unexpected errors on rollback', async () => {
      const { db, beds } = buildDb();
      beds.dropIndex.mockRejectedValue(new Error('connection lost'));

      await expect(down(db)).rejects.toThrow('connection lost');
    });
  });
});
