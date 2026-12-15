import { asClass } from 'awilix';
import { Collection, type Db, type Document, type Filter } from 'mongodb';

import { up } from '../../../../../migrations/scripts/20261125120000-create-weather-climatology-collections.js';
import type {
  ArchiveSpendingEntry,
  ArchiveSpendingRepository
} from '../../../../../src/Contexts/Weather/History/domain/index.js';
import { MongoArchiveSpendingRepository } from '../../../../../src/Contexts/Weather/History/infrastructure/persistence/MongoArchiveSpendingRepository.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';

const COLLECTION = 'weather_archive_spending';
const TTL_INDEX = 'weather_archive_spending_at_ttl';
const NOW = new Date('2026-11-25T12:00:00.000Z');
const HOUR = 3_600_000;

type PlanNode = { stage: unknown; indexName: unknown };

const planStages = (node: unknown): PlanNode[] => {
  if (!node || typeof node !== 'object') return [];
  const plan = node as Record<string, unknown>;
  const children = [
    plan.inputStage,
    ...(Array.isArray(plan.inputStages) ? (plan.inputStages as unknown[]) : [])
  ];
  return [
    { stage: plan.stage, indexName: plan.indexName },
    ...children.flatMap(planStages)
  ];
};

const filterSentBy = async (
  read: () => Promise<unknown>
): Promise<Filter<Document>> => {
  const findSpy = jest.spyOn(Collection.prototype, 'find');

  try {
    await read();
    const [filter] = findSpy.mock.calls.at(-1) ?? [];
    if (filter === undefined) throw new TypeError('No find was sent');

    return filter;
  } finally {
    findSpy.mockRestore();
  }
};

const spentHoursAgo = (hours: number, cost: number): ArchiveSpendingEntry => ({
  at: new Date(NOW.getTime() - hours * HOUR),
  cost,
  cell: 'ezjmgt',
  work: 'extension'
});

describe('MongoArchiveSpendingRepository (integration)', () => {
  let context: DbTestContext;
  let db: Db;
  let repository: ArchiveSpendingRepository;

  beforeAll(async () => {
    context = await createDbTestContext({
      archiveSpendingRepository: asClass(
        MongoArchiveSpendingRepository
      ).singleton()
    });
    db = context.db;
    await up(db);
    repository = context.container.resolve<ArchiveSpendingRepository>(
      'archiveSpendingRepository'
    );
  });

  beforeEach(async () => {
    await context.reset();
  });

  afterAll(async () => {
    await context.close();
  });

  it('reads back only the entries recorded at or after an instant', async () => {
    const edge = spentHoursAgo(24, 6.43);
    await repository.record(spentHoursAgo(25, 16.7));
    await repository.record(edge);
    await repository.record(spentHoursAgo(1, 2.6));

    const found = await repository.findSince(edge.at);

    expect(found).toHaveLength(2);
    expect(found).toEqual(
      expect.arrayContaining([edge, spentHoursAgo(1, 2.6)])
    );
  });

  it('stores each entry under its own identifier with no extra fields', async () => {
    await repository.record(spentHoursAgo(1, 2.6));
    await repository.record(spentHoursAgo(1, 2.6));

    const documents = await db.collection(COLLECTION).find({}).toArray();

    expect(documents).toHaveLength(2);
    expect(new Set(documents.map(({ _id }) => String(_id))).size).toBe(2);
    expect(
      Object.keys(documents[0] ?? {}).sort((a, b) => a.localeCompare(b))
    ).toEqual(['_id', 'at', 'cell', 'cost', 'work']);
  });

  it('expires entries 25 hours after they were recorded', async () => {
    const indexes = await db.collection(COLLECTION).indexes();

    expect(indexes).toContainEqual(
      expect.objectContaining({
        name: TTL_INDEX,
        key: { at: 1 },
        expireAfterSeconds: 90_000
      })
    );
  });

  it('serves the recent-spending query from the expiry index', async () => {
    await repository.record(spentHoursAgo(1, 2.6));
    const filter = await filterSentBy(() =>
      repository.findSince(new Date(NOW.getTime() - 24 * HOUR))
    );

    const explain = await db
      .collection(COLLECTION)
      .find(filter)
      .explain('executionStats');
    const stages = planStages(
      (explain.executionStats as { executionStages: unknown }).executionStages
    );

    expect(stages.map(({ stage }) => stage)).not.toContain('COLLSCAN');
    expect(stages).toContainEqual({ stage: 'IXSCAN', indexName: TTL_INDEX });
  });
});
