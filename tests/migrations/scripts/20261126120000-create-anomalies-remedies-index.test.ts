import {
  down,
  type MigrationCollection,
  type MigrationDb,
  up
} from '../../../migrations/scripts/20261126120000-create-anomalies-remedies-index.js';

const mongoError = (code: number): Error =>
  Object.assign(new Error(`mongo error ${code}`), { code });

const NAMESPACE_NOT_FOUND = mongoError(26);
const INDEX_NOT_FOUND = mongoError(27);

type FakeCollection = {
  createIndex: jest.Mock;
  dropIndex: jest.Mock;
};

const buildDb = () => {
  const anomalies: FakeCollection = {
    createIndex: jest.fn().mockResolvedValue('anomalies_remedies_input'),
    dropIndex: jest.fn().mockResolvedValue({})
  };

  const collection = jest.fn((name: string): MigrationCollection => {
    if (name === 'anomalies') return anomalies;
    throw new Error(`Unexpected collection ${name}`);
  });

  const db: MigrationDb = { collection };

  return { db, anomalies, collection };
};

describe('anomalies remedy inputs index migration', () => {
  describe('up', () => {
    it('indexes every stored remedy input, neither unique nor partial', async () => {
      const { db, anomalies, collection } = buildDb();

      await up(db);

      expect(collection).toHaveBeenCalledWith('anomalies');
      expect(anomalies.createIndex).toHaveBeenCalledWith(
        { 'remedies.input': 1 },
        { name: 'anomalies_remedies_input' }
      );
    });

    it('wraps and rethrows errors when index creation fails', async () => {
      const { db, anomalies } = buildDb();
      anomalies.createIndex.mockRejectedValue(new Error('disk full'));

      await expect(up(db)).rejects.toThrow(
        'Cannot create index anomalies_remedies_input on anomalies: disk full'
      );
    });
  });

  describe('down', () => {
    it('drops the index', async () => {
      const { db, anomalies } = buildDb();

      await down(db);

      expect(anomalies.dropIndex).toHaveBeenCalledWith(
        'anomalies_remedies_input'
      );
    });

    it.each([
      ['the index is already gone', INDEX_NOT_FOUND],
      ['the collection does not exist', NAMESPACE_NOT_FOUND]
    ])('succeeds when %s', async (_case, error) => {
      const { db, anomalies } = buildDb();
      anomalies.dropIndex.mockRejectedValue(error);

      await expect(down(db)).resolves.toBeUndefined();
    });

    it('rethrows unexpected errors on rollback', async () => {
      const { db, anomalies } = buildDb();
      anomalies.dropIndex.mockRejectedValue(new Error('connection lost'));

      await expect(down(db)).rejects.toThrow('connection lost');
    });
  });
});
