import { trace } from '@opentelemetry/api';
import type { Db } from 'mongodb';

import { up as createOutboxCollection } from '../../../../../../migrations/scripts/20261114120000-create-outbox-collection.js';
import { BedDeleted } from '../../../../../../src/Contexts/Agro/Beds/domain/events/index.js';
import type { OutboxRepository } from '../../../../../../src/Contexts/shared/application/outbox/index.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { random } from '../../../../shared/fixtures/random.js';
import {
  startTestTracing,
  type TestTracing
} from '../../telemetry/__fixtures__/testTracing.js';

const bedDeleted = (): BedDeleted =>
  new BedDeleted({
    bedId: random.uuid(),
    ownerId: random.uuid(),
    deletedBy: 'gardener',
    occurredAt: new Date().toISOString()
  });

describe('MongoOutboxRepository trace context', () => {
  let context: DbTestContext;
  let db: Db;
  let outboxRepository: OutboxRepository;
  let tracing: TestTracing;

  beforeAll(async () => {
    context = await createDbTestContext();
    db = context.db;
    outboxRepository =
      context.container.resolve<OutboxRepository>('outboxRepository');
  });

  beforeEach(async () => {
    await context.reset();
    await createOutboxCollection(db);
    tracing = startTestTracing();
  });

  afterEach(async () => {
    await tracing.shutdown();
  });

  afterAll(async () => {
    await context.close();
  });

  const storedDocuments = () => db.collection('outbox').find().toArray();

  it('should store the context of the active span with each event', async () => {
    const traceId = await trace
      .getTracer('test')
      .startActiveSpan('request', async (span) => {
        await outboxRepository.stage([bedDeleted(), bedDeleted()]);
        span.end();
        return span.spanContext().traceId;
      });

    const documents = await storedDocuments();
    expect(documents).toHaveLength(2);
    for (const document of documents) {
      expect(document.traceContext).toEqual({
        traceparent: expect.stringContaining(traceId) as string
      });
    }
  });

  it('should omit the field without an active span', async () => {
    await outboxRepository.stage([bedDeleted()]);

    const [document] = await storedDocuments();
    expect(document).toBeDefined();
    expect(document).not.toHaveProperty('traceContext');
  });
});
