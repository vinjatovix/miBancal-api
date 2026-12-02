import {
  down,
  type PartialIndex,
  type PartialIndexCollection,
  type PartialIndexDb,
  up
} from '../../../migrations/scripts/20261202130000-create-reminders-anomaly-index.js';

const REMINDERS = 'reminders';
const BY_ANOMALY = 'reminders_userId_anomalySlug_status_scheduledDate';

const BY_ANOMALY_DEFINITION = {
  name: BY_ANOMALY,
  key: { userId: 1, anomalySlug: 1, status: 1, scheduledDate: 1, _id: 1 },
  partialFilterExpression: { anomalySlug: { $exists: true } }
} satisfies PartialIndex;

const BY_ANOMALY_OPTIONS = {
  name: BY_ANOMALY,
  partialFilterExpression: BY_ANOMALY_DEFINITION.partialFilterExpression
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
  const reminders: FakeCollection = {
    indexes: jest.fn().mockResolvedValue(existing),
    createIndex: jest.fn().mockResolvedValue('created'),
    dropIndex: jest.fn().mockResolvedValue({}),
    drop: jest.fn().mockResolvedValue(true)
  };
  const collection = jest.fn((name: string): PartialIndexCollection => {
    if (name !== REMINDERS) throw new Error(`Unexpected collection ${name}`);
    return reminders;
  });
  const db: PartialIndexDb = { collection };

  return { db, reminders };
};

describe('reminders by-anomaly index migration', () => {
  describe('up', () => {
    it('creates the partial index of linked reminders by anomaly, status and due day', async () => {
      const { db, reminders } = buildDb();

      await up(db);

      expect(reminders.createIndex).toHaveBeenCalledWith(
        BY_ANOMALY_DEFINITION.key,
        BY_ANOMALY_OPTIONS
      );
    });

    it('leaves an identical index alone when it runs again', async () => {
      const { db, reminders } = buildDb([BY_ANOMALY_DEFINITION]);

      await up(db);

      expect(reminders.dropIndex).not.toHaveBeenCalled();
      expect(reminders.createIndex).not.toHaveBeenCalled();
    });

    it.each<[string, PartialIndex]>([
      [
        'its key differs',
        {
          ...BY_ANOMALY_DEFINITION,
          key: { userId: 1, anomalySlug: 1, status: 1 }
        }
      ],
      [
        'it has no partial filter',
        { name: BY_ANOMALY, key: BY_ANOMALY_DEFINITION.key }
      ],
      [
        'its partial filter differs',
        {
          ...BY_ANOMALY_DEFINITION,
          partialFilterExpression: { anomalySlug: { $type: 'string' } }
        }
      ]
    ])('rebuilds the index when %s', async (_case, existing) => {
      const { db, reminders } = buildDb([existing]);

      await up(db);

      expect(reminders.dropIndex).toHaveBeenCalledWith(BY_ANOMALY);
      expect(reminders.createIndex).toHaveBeenCalledWith(
        BY_ANOMALY_DEFINITION.key,
        BY_ANOMALY_OPTIONS
      );
    });

    it('creates the index on a collection the server does not list yet', async () => {
      const { db, reminders } = buildDb();
      reminders.indexes.mockRejectedValue(NAMESPACE_NOT_FOUND);

      await up(db);

      expect(reminders.createIndex).toHaveBeenCalledTimes(1);
    });

    it('names the collection and index when the index cannot be built', async () => {
      const { db, reminders } = buildDb();
      reminders.createIndex.mockRejectedValue(new Error('disk full'));

      await expect(up(db)).rejects.toThrow(
        /reminders_userId_anomalySlug_\w+ on reminders: disk full/
      );
    });
  });

  describe('down', () => {
    it('drops the index and keeps the collection', async () => {
      const { db, reminders } = buildDb();

      await down(db);

      expect(reminders.dropIndex).toHaveBeenCalledWith(BY_ANOMALY);
      expect(reminders.drop).not.toHaveBeenCalled();
    });

    it.each([
      ['the index is already gone', INDEX_NOT_FOUND],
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
        /reminders_userId_anomalySlug_\w+ on reminders: connection lost/
      );
    });
  });
});
