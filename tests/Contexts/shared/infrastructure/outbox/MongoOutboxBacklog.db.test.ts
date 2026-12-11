import { Collection, type Db, type Document, FindCursor } from 'mongodb';
import { v7 as uuidv7 } from 'uuid';

import { up as createOutbox } from '../../../../../migrations/scripts/20261114120000-create-outbox-collection.js';
import { MongoOutboxBacklog } from '../../../../../src/Contexts/shared/infrastructure/outbox/index.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';

const COLLECTION_NAME = 'outbox';
const INDEX_NAME = 'outbox_processedAt_id';

type OutboxDocument = {
  _id: string;
  eventName: string;
  occurredAt: Date;
  aggregateId: string;
  payload: Record<string, unknown>;
  createdAt: Date;
  processedAt?: Date;
};

type PlanNode = { stage?: unknown; indexName?: unknown };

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

// findOne builds its cursor through find, so explaining a clone of that cursor
// checks the query the backlog really sends.
const explainTheBacklogQuery = async (
  backlog: MongoOutboxBacklog
): Promise<Document> => {
  const find = jest.spyOn(Collection.prototype, 'find');
  let built: unknown[];

  try {
    await backlog.oldestPendingCreatedAt();
  } finally {
    built = find.mock.results.map((result): unknown => result.value);
    find.mockRestore();
  }

  const cursors = built.filter(
    (cursor): cursor is FindCursor<Document> =>
      cursor instanceof FindCursor &&
      cursor.namespace.collection === COLLECTION_NAME
  );
  expect(cursors).toHaveLength(1);
  const [cursor] = cursors;
  if (cursor === undefined) throw new TypeError('The backlog sent no query');

  return cursor.clone().explain('executionStats');
};

const createOutboxDocument = ({
  createdAt,
  processedAt
}: {
  createdAt: Date;
  processedAt?: Date;
}): OutboxDocument => ({
  _id: uuidv7(),
  eventName: 'bed.deleted',
  occurredAt: createdAt,
  aggregateId: 'bed-123',
  payload: { bedId: 'bed-123' },
  createdAt,
  ...(processedAt ? { processedAt } : {})
});

describe('MongoOutboxBacklog (db)', () => {
  let context: DbTestContext;
  let db: Db;
  let outboxCollection: Collection<OutboxDocument>;
  let backlog: MongoOutboxBacklog;

  beforeAll(async () => {
    context = await createDbTestContext();
    db = context.db;
    await createOutbox(db);
    outboxCollection = db.collection<OutboxDocument>(COLLECTION_NAME);
    backlog = new MongoOutboxBacklog({
      outboxCollection: outboxCollection as unknown as Collection<Document>
    });
  });

  afterAll(async () => {
    await context.close();
  });

  beforeEach(async () => {
    await outboxCollection.deleteMany({});
  });

  it('should find nothing pending in an empty outbox', async () => {
    await expect(backlog.oldestPendingCreatedAt()).resolves.toBeUndefined();
  });

  it('should find nothing pending when every event was processed', async () => {
    await outboxCollection.insertOne(
      createOutboxDocument({
        createdAt: new Date('2026-12-11T09:00:00.000Z'),
        processedAt: new Date('2026-12-11T09:00:01.000Z')
      })
    );

    await expect(backlog.oldestPendingCreatedAt()).resolves.toBeUndefined();
  });

  it('should give when the oldest pending event was written, ignoring older processed ones', async () => {
    const documents = [
      createOutboxDocument({
        createdAt: new Date('2026-12-11T08:00:00.000Z'),
        processedAt: new Date('2026-12-11T08:00:01.000Z')
      }),
      createOutboxDocument({ createdAt: new Date('2026-12-11T09:00:00.000Z') }),
      createOutboxDocument({ createdAt: new Date('2026-12-11T09:05:00.000Z') })
    ];
    await outboxCollection.insertMany(documents);

    const oldest = await backlog.oldestPendingCreatedAt();

    expect(oldest).toBeInstanceOf(Date);
    expect(oldest?.toISOString()).toBe('2026-12-11T09:00:00.000Z');
  });

  it('should read the oldest pending event through the pending index, never a collection scan', async () => {
    await outboxCollection.insertMany([
      createOutboxDocument({
        createdAt: new Date('2026-12-11T08:00:00.000Z'),
        processedAt: new Date('2026-12-11T08:00:01.000Z')
      }),
      createOutboxDocument({ createdAt: new Date('2026-12-11T09:00:00.000Z') }),
      createOutboxDocument({ createdAt: new Date('2026-12-11T09:05:00.000Z') })
    ]);

    const explain = await explainTheBacklogQuery(backlog);

    const executionStats = explain.executionStats as {
      executionStages: unknown;
      totalDocsExamined: number;
    };
    const stages = planStages(executionStats.executionStages);
    expect(stages.map(({ stage }) => stage)).not.toContain('COLLSCAN');
    expect(stages).toContainEqual({ stage: 'IXSCAN', indexName: INDEX_NAME });
    expect(executionStats.totalDocsExamined).toBeLessThanOrEqual(1);
  });
});
