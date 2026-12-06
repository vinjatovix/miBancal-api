import {
  down,
  type EmergenceMigrationCollection,
  type EmergenceMigrationDb,
  up
} from '../../../migrations/scripts/20261206140000-anomalies-emergence-flights.js';

const ANOMALIES = 'anomalies';

type Filter = Record<string, unknown>;
type Pipeline = Record<string, unknown>[];

type FakeCollection = {
  find: jest.Mock;
  updateMany: jest.Mock<Promise<unknown>, [Filter, Pipeline]>;
};

const buildDb = (slugsWithSeveralFlights: string[] = []) => {
  const anomalies: FakeCollection = {
    find: jest.fn(() => ({
      toArray: () =>
        Promise.resolve(slugsWithSeveralFlights.map((slug) => ({ slug })))
    })),
    updateMany: jest
      .fn<Promise<unknown>, [Filter, Pipeline]>()
      .mockResolvedValue({ modifiedCount: 1 })
  };
  const collection = jest.fn((name: string): EmergenceMigrationCollection => {
    if (name !== ANOMALIES) throw new Error(`Unexpected collection ${name}`);
    return anomalies;
  });
  const db: EmergenceMigrationDb = { collection };

  return { db, anomalies };
};

const sentUpdate = (anomalies: FakeCollection): [Filter, Pipeline] => {
  const [call] = anomalies.updateMany.mock.calls;
  if (call === undefined) throw new Error('No update was sent');
  return call;
};

const hasNull = (value: unknown): boolean => {
  if (value === null) return true;
  if (typeof value !== 'object' || value instanceof Date) return false;
  return Object.values(value).some(hasNull);
};

describe('anomalies emergence flights migration', () => {
  it.each([
    ['up', up],
    ['down', down]
  ])('writes no null on the way %s', async (_direction, migrate) => {
    const { db, anomalies } = buildDb();

    await migrate(db);

    expect(hasNull(sentUpdate(anomalies))).toBe(false);
  });

  it('refuses to go down before any write when a model holds several flights, naming it', async () => {
    const { db, anomalies } = buildDb(['carpocapsa', 'mosca-de-la-col']);

    await expect(down(db)).rejects.toThrow(/carpocapsa, mosca-de-la-col/);
    expect(anomalies.updateMany).not.toHaveBeenCalled();
  });
});
