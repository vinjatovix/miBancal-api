import {
  down,
  type MigrationCollection,
  type MigrationDb,
  type MigrationIndex,
  type MigrationIndexOptions,
  up
} from '../../migrations/scripts/20261124120000-plant-instances-sown-at.js';

const PLANTED_INDEXES: MigrationIndex[] = [
  {
    name: 'plant_instances_user_planted_idx',
    key: { userId: 1, instanceStatus: 1, plantedAt: -1, _id: -1 }
  },
  {
    name: 'plant_instances_user_bed_idx',
    key: { userId: 1, bedId: 1, instanceStatus: 1, plantedAt: -1, _id: -1 }
  },
  {
    name: 'plant_instances_user_plant_idx',
    key: { userId: 1, plantId: 1, instanceStatus: 1, plantedAt: -1, _id: -1 }
  },
  {
    name: 'plant_instances_user_id_idx',
    key: { userId: 1, _id: 1 }
  },
  {
    name: 'plant_instances_bed_active_idx',
    key: { bedId: 1, userId: 1, instanceStatus: 1, plantedAt: 1, _id: 1 }
  }
];

const SOWN_INDEXES: MigrationIndex[] = [
  {
    name: 'plant_instances_user_sown_idx',
    key: { userId: 1, instanceStatus: 1, sownAt: -1, _id: -1 }
  },
  {
    name: 'plant_instances_user_bed_idx',
    key: { userId: 1, bedId: 1, instanceStatus: 1, sownAt: -1, _id: -1 }
  },
  {
    name: 'plant_instances_user_plant_idx',
    key: { userId: 1, plantId: 1, instanceStatus: 1, sownAt: -1, _id: -1 }
  },
  {
    name: 'plant_instances_user_id_idx',
    key: { userId: 1, _id: 1 }
  },
  {
    name: 'plant_instances_bed_active_idx',
    key: { bedId: 1, userId: 1, instanceStatus: 1, sownAt: 1, _id: 1 }
  }
];

const indexNamed = (
  indexes: MigrationIndex[],
  name: string
): MigrationIndex | undefined => indexes.find((index) => index.name === name);

const byName = (a: MigrationIndex, b: MigrationIndex): number =>
  a.name.localeCompare(b.name);

const buildDb = (initialIndexes: MigrationIndex[]) => {
  const stored = new Map(initialIndexes.map((index) => [index.name, index]));

  const indexes = jest.fn((): Promise<MigrationIndex[]> =>
    Promise.resolve([...stored.values()])
  );
  const createIndex = jest.fn(
    (
      key: Record<string, number>,
      options: MigrationIndexOptions
    ): Promise<string> => {
      stored.set(options.name, { key, name: options.name });
      return Promise.resolve(options.name);
    }
  );
  const dropIndex = jest.fn((name: string): Promise<unknown> => {
    stored.delete(name);
    return Promise.resolve();
  });
  const updateMany = jest.fn((): Promise<unknown> => Promise.resolve({}));

  const collection: MigrationCollection = {
    indexes,
    createIndex,
    dropIndex,
    updateMany
  };
  const db: MigrationDb = {
    collection: jest.fn((): MigrationCollection => collection)
  };

  return {
    db,
    indexes,
    createIndex,
    dropIndex,
    updateMany,
    storedIndexes: (): MigrationIndex[] => [...stored.values()].sort(byName)
  };
};

describe('plant instances sowing day migration', () => {
  describe('up', () => {
    it('turns every stored planting instant into its UTC sowing day', async () => {
      const { db, updateMany } = buildDb(PLANTED_INDEXES);

      await up(db);

      expect(updateMany).toHaveBeenCalledWith(
        { plantedAt: { $exists: true } },
        [
          {
            $set: {
              sownAt: {
                $ifNull: [
                  '$sownAt',
                  {
                    $dateToString: {
                      format: '%Y-%m-%d',
                      date: { $toDate: '$plantedAt' },
                      timezone: 'UTC'
                    }
                  }
                ]
              }
            }
          },
          { $unset: 'plantedAt' }
        ]
      );
    });

    it('never writes a transplant day', async () => {
      const { db, updateMany } = buildDb(PLANTED_INDEXES);

      await up(db);

      expect(JSON.stringify(updateMany.mock.calls)).not.toContain(
        'transplantedAt'
      );
    });

    it('rebuilds the indexes on the sowing day and leaves the id index alone', async () => {
      const { db, storedIndexes, dropIndex, createIndex } =
        buildDb(PLANTED_INDEXES);

      await up(db);

      expect(storedIndexes()).toEqual([...SOWN_INDEXES].sort(byName));
      expect(dropIndex).toHaveBeenCalledWith(
        'plant_instances_user_planted_idx'
      );
      expect(dropIndex).not.toHaveBeenCalledWith('plant_instances_user_id_idx');
      expect(createIndex).not.toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ name: 'plant_instances_user_id_idx' })
      );
    });

    it('drops and creates nothing when the indexes already match', async () => {
      const { db, dropIndex, createIndex } = buildDb(SOWN_INDEXES);

      await up(db);

      expect(dropIndex).not.toHaveBeenCalled();
      expect(createIndex).not.toHaveBeenCalled();
    });
  });

  describe('down', () => {
    it('turns each sowing day back into a midnight planting instant', async () => {
      const { db, updateMany } = buildDb(SOWN_INDEXES);

      await down(db);

      expect(updateMany).toHaveBeenCalledWith({ sownAt: { $exists: true } }, [
        { $set: { plantedAt: { $concat: ['$sownAt', 'T00:00:00.000Z'] } } },
        { $unset: ['sownAt', 'transplantedAt'] }
      ]);
    });

    it('restores the original index names and keys', async () => {
      const { db, storedIndexes } = buildDb(SOWN_INDEXES);

      await down(db);

      expect(storedIndexes()).toEqual([...PLANTED_INDEXES].sort(byName));
      expect(
        indexNamed(storedIndexes(), 'plant_instances_user_sown_idx')
      ).toBeUndefined();
    });
  });
});
