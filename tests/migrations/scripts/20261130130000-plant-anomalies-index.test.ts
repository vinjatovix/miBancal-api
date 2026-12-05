import {
  down,
  type MigrationCollection,
  type MigrationDb,
  up
} from '../../../migrations/scripts/20261130130000-plant-anomalies-index.js';

const mongoError = (code: number): Error =>
  Object.assign(new Error(`mongo error ${code}`), { code });

const NAMESPACE_NOT_FOUND = mongoError(26);
const INDEX_NOT_FOUND = mongoError(27);

type FakeCollection = {
  createIndex: jest.Mock;
  dropIndex: jest.Mock;
};

const buildDb = () => {
  const plants: FakeCollection = {
    createIndex: jest.fn().mockResolvedValue('plants_anomalies_idx'),
    dropIndex: jest.fn().mockResolvedValue({})
  };

  const collection = jest.fn((name: string): MigrationCollection => {
    if (name === 'plants') return plants;
    throw new Error(`Unexpected collection ${name}`);
  });

  const db: MigrationDb = { collection };

  return { db, plants, collection };
};

describe('plant anomalies index migration', () => {
  describe('up', () => {
    it('indexes every named anomaly slug with the plant collation', async () => {
      const { db, plants, collection } = buildDb();

      await up(db);

      expect(collection).toHaveBeenCalledWith('plants');
      expect(plants.createIndex).toHaveBeenCalledWith(
        { anomalies: 1 },
        {
          name: 'plants_anomalies_idx',
          collation: { locale: 'es', strength: 2 }
        }
      );
    });

    it('rethrows a failed index creation keeping the original cause', async () => {
      const { db, plants } = buildDb();
      const failure = new Error('disk full');
      plants.createIndex.mockRejectedValue(failure);

      await expect(up(db)).rejects.toMatchObject({ cause: failure });
    });
  });

  describe('down', () => {
    it('drops the index', async () => {
      const { db, plants } = buildDb();

      await down(db);

      expect(plants.dropIndex).toHaveBeenCalledWith('plants_anomalies_idx');
    });

    it.each([
      ['the index is already gone', INDEX_NOT_FOUND],
      ['the collection does not exist', NAMESPACE_NOT_FOUND]
    ])('succeeds when %s', async (_case, error) => {
      const { db, plants } = buildDb();
      plants.dropIndex.mockRejectedValue(error);

      await expect(down(db)).resolves.toBeUndefined();
    });

    it('rethrows unexpected errors on rollback', async () => {
      const { db, plants } = buildDb();
      const failure = new Error('connection lost');
      plants.dropIndex.mockRejectedValue(failure);

      await expect(down(db)).rejects.toBe(failure);
    });
  });
});
