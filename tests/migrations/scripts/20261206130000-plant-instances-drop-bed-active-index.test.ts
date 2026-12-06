import {
  down,
  type IndexCollection,
  type IndexDb,
  up
} from '../../../migrations/scripts/20261206130000-plant-instances-drop-bed-active-index.js';

const PLANT_INSTANCES = 'plant_instances';
const BED_ACTIVE = 'plant_instances_bed_active_idx';
const BED_ACTIVE_KEY = {
  bedId: 1,
  userId: 1,
  instanceStatus: 1,
  sownAt: 1,
  _id: 1
};

const mongoError = (code: number): Error =>
  Object.assign(new Error(`mongo error ${code}`), { code });

const NAMESPACE_NOT_FOUND = mongoError(26);
const INDEX_NOT_FOUND = mongoError(27);

type FakeCollection = {
  createIndex: jest.Mock;
  dropIndex: jest.Mock;
  drop: jest.Mock;
};

const buildDb = () => {
  const plantInstances: FakeCollection = {
    createIndex: jest.fn().mockResolvedValue('created'),
    dropIndex: jest.fn().mockResolvedValue({}),
    drop: jest.fn().mockResolvedValue(true)
  };
  const collection = jest.fn((name: string): IndexCollection => {
    if (name !== PLANT_INSTANCES)
      throw new Error(`Unexpected collection ${name}`);
    return plantInstances;
  });
  const db: IndexDb = { collection };

  return { db, plantInstances };
};

describe('drop the bed-first crops index migration', () => {
  describe('up', () => {
    it('drops the bed-first index and keeps the collection', async () => {
      const { db, plantInstances } = buildDb();

      await up(db);

      expect(plantInstances.dropIndex).toHaveBeenCalledWith(BED_ACTIVE);
      expect(plantInstances.drop).not.toHaveBeenCalled();
    });

    it.each([
      ['the index is already gone', INDEX_NOT_FOUND],
      ['the collection does not exist', NAMESPACE_NOT_FOUND]
    ])('succeeds when %s', async (_case, error) => {
      const { db, plantInstances } = buildDb();
      plantInstances.dropIndex.mockRejectedValue(error);

      await expect(up(db)).resolves.toBeUndefined();
    });

    it('names the collection and index on an unexpected error', async () => {
      const { db, plantInstances } = buildDb();
      plantInstances.dropIndex.mockRejectedValue(new Error('connection lost'));

      await expect(up(db)).rejects.toThrow(
        /plant_instances_bed_active_idx on plant_instances: connection lost/
      );
    });
  });

  describe('down', () => {
    it('rebuilds the bed-first index on the sowing day', async () => {
      const { db, plantInstances } = buildDb();

      await down(db);

      expect(plantInstances.createIndex).toHaveBeenCalledWith(BED_ACTIVE_KEY, {
        name: BED_ACTIVE
      });
    });

    it('names the collection and index when the index cannot be built', async () => {
      const { db, plantInstances } = buildDb();
      plantInstances.createIndex.mockRejectedValue(new Error('disk full'));

      await expect(down(db)).rejects.toThrow(
        /plant_instances_bed_active_idx on plant_instances: disk full/
      );
    });
  });
});
