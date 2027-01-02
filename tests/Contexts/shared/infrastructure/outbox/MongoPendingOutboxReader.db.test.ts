import type { Collection, Document, FindCursor } from 'mongodb';
import type { MockInstance } from 'vitest';

import { up as createOutbox } from '../../../../../migrations/scripts/20261114120000-create-outbox-collection.js';
import { MongoPendingOutboxReader } from '../../../../../src/Contexts/shared/infrastructure/outbox/index.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';

type OutboxDocument = Document & { _id: string };

const PAGE_SIZE = 2;
const STORED_BEFORE = new Date('2026-12-24T10:00:00.000Z');
const INDEX_NAME = 'outbox_processedAt_id';
const DAY_MS = 24 * 60 * 60 * 1000;

describe('MongoPendingOutboxReader (real database)', () => {
  let context: DbTestContext;
  let outbox: Collection<OutboxDocument>;
  let reader: MongoPendingOutboxReader;
  let find: MockInstance<() => FindCursor<Document>>;

  beforeAll(async () => {
    context = await createDbTestContext();
    await createOutbox(context.db);
    outbox = context.db.collection<OutboxDocument>('outbox');
    const outboxCollection = context.db.collection<Document>('outbox');
    find = vi.spyOn(outboxCollection, 'find');
    reader = new MongoPendingOutboxReader({
      outboxCollection,
      workerConfig: { OUTBOX_WORKER_FALLBACK_BATCH_SIZE: PAGE_SIZE }
    });
  });

  beforeEach(async () => {
    await context.reset();
    find.mockClear();
  });

  afterAll(async () => {
    await context.close();
  });

  const store = async (
    id: string,
    overrides: Partial<OutboxDocument> = {}
  ): Promise<void> => {
    await outbox.insertOne({
      _id: id,
      eventName: 'bed.deleted',
      aggregateId: `aggregate-${id}`,
      occurredAt: STORED_BEFORE,
      payload: { bedId: id },
      createdAt: STORED_BEFORE,
      ...overrides
    });
  };

  const planOfItsQuery = async (): Promise<string> => {
    const cursor = find.mock.results[0]?.value as FindCursor<Document>;

    return JSON.stringify(await cursor.clone().explain('executionStats'));
  };

  const pageIds = async (afterId?: string): Promise<string[]> =>
    (
      await reader.nextPage({
        storedBefore: STORED_BEFORE,
        ...(afterId !== undefined && { afterId })
      })
    ).map(({ eventId }) => eventId);

  it('pages every pending event in id order until none is left', async () => {
    for (const id of ['c', 'a', 'e', 'b', 'd']) await store(id);

    await expect(pageIds()).resolves.toEqual(['a', 'b']);
    await expect(pageIds('b')).resolves.toEqual(['c', 'd']);
    await expect(pageIds('d')).resolves.toEqual(['e']);
    await expect(pageIds('e')).resolves.toEqual([]);
  });

  it('gives the whole record, with the optional fields only when they are stored', async () => {
    const traceContext = {
      traceparent: '00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01'
    };
    await store('a', { traceContext, causationId: 'cause' });
    await store('b');

    const [traced, plain] = await reader.nextPage({
      storedBefore: STORED_BEFORE
    });

    expect(traced).toEqual({
      eventId: 'a',
      eventName: 'bed.deleted',
      aggregateId: 'aggregate-a',
      occurredAt: STORED_BEFORE,
      payload: { bedId: 'a' },
      createdAt: STORED_BEFORE,
      traceContext,
      causationId: 'cause'
    });
    expect(plain).not.toHaveProperty('traceContext');
    expect(plain).not.toHaveProperty('causationId');
  });

  it('leaves out an event stored after the limit and one already delivered', async () => {
    await store('recent', {
      createdAt: new Date(STORED_BEFORE.getTime() + 1)
    });
    await store('delivered', { processedAt: STORED_BEFORE });
    await store('pending');

    await expect(pageIds()).resolves.toEqual(['pending']);
  });

  it('gives an event that has been pending for more than 14 days', async () => {
    await store('old', {
      createdAt: new Date(STORED_BEFORE.getTime() - 15 * DAY_MS)
    });

    await expect(pageIds()).resolves.toEqual(['old']);
  });

  describe('overdue events', () => {
    const hasOverdue = (...exceptIds: string[]): Promise<boolean> =>
      reader.hasOverdue({ storedBefore: STORED_BEFORE, exceptIds });

    it('finds a pending event stored before the limit, whatever its id is', async () => {
      await store('0');

      await expect(hasOverdue()).resolves.toBe(true);
    });

    it('finds nothing for a recent event or a delivered one', async () => {
      await store('recent', {
        createdAt: new Date(STORED_BEFORE.getTime() + 1)
      });
      await store('delivered', { processedAt: STORED_BEFORE });

      await expect(hasOverdue()).resolves.toBe(false);
    });

    it('ignores a refused event, but not another one next to it', async () => {
      await store('refused');
      await expect(hasOverdue('refused')).resolves.toBe(false);

      await store('stuck');
      await expect(hasOverdue('refused')).resolves.toBe(true);
    });

    it('is answered through the index', async () => {
      await store('a');

      await hasOverdue('refused');

      const plan = await planOfItsQuery();

      expect(plan).toContain(`"indexName":"${INDEX_NAME}"`);
      expect(plan).not.toContain('"stage":"COLLSCAN"');
    });
  });

  it('reads a page through the index without sorting in memory', async () => {
    await store('a');

    await pageIds('0');

    const plan = await planOfItsQuery();

    expect(plan).toContain(`"indexName":"${INDEX_NAME}"`);
    expect(plan).not.toContain('"stage":"SORT"');
  });
});
