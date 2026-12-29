import type { Db } from 'mongodb';
import { v7 as uuidv7 } from 'uuid';

import { up as createProcessedEventsCollection } from '../../../../../../migrations/scripts/20261116120000-create-processed-events-collection.js';
import { up as extendClaims } from '../../../../../../migrations/scripts/20261224120000-extend-processed-events-claims.js';
import type { UnitOfWork } from '../../../../../../src/Contexts/shared/application/interfaces/index.js';
import { EventAlreadyClaimedException } from '../../../../../../src/Contexts/shared/domain/events/index.js';
import { MongoProcessedEventsRepository } from '../../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoProcessedEventsRepository.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { executionOfTheOnlyFind } from '../../../../../shared/infrastructure/persistence/mongo/queryPlan.js';

class RollbackError extends Error {}

const CONSUMER = 'test-consumer';

let context: DbTestContext;
let db: Db;
let repository: MongoProcessedEventsRepository;
let unitOfWork: UnitOfWork;

describe('MongoProcessedEventsRepository (integration)', () => {
  beforeAll(async () => {
    context = await createDbTestContext();
    db = context.db;
    repository = new MongoProcessedEventsRepository({ db });
    unitOfWork = context.container.resolve<UnitOfWork>('unitOfWork');
    await createProcessedEventsCollection(db);
    await extendClaims(db);
  });

  beforeEach(async () => {
    await context.reset();
    await createProcessedEventsCollection(db);
    await extendClaims(db);
  });

  afterAll(async () => {
    await context.close();
  });

  describe('claim', () => {
    it('records a new event id and makes it discoverable via has', async () => {
      const eventId = uuidv7();

      await repository.claim(CONSUMER, eventId);

      const exists = await repository.has(CONSUMER, eventId);
      expect(exists).toBe(true);

      const doc = await db
        .collection<{
          _id: string;
          consumer: string;
          eventId: string;
          processedAt: Date;
        }>('processed_events')
        .findOne({ _id: `${CONSUMER}#${eventId}` });
      expect(doc?.consumer).toBe(CONSUMER);
      expect(doc?.eventId).toBe(eventId);
      expect(doc?.processedAt).toBeInstanceOf(Date);
    });

    it('throws EventAlreadyClaimedException on repeat claim by the same consumer', async () => {
      const eventId = uuidv7();
      await repository.claim(CONSUMER, eventId);

      await expect(repository.claim(CONSUMER, eventId)).rejects.toThrow(
        EventAlreadyClaimedException
      );
      await expect(repository.claim(CONSUMER, eventId)).rejects.toMatchObject({
        consumer: CONSUMER,
        eventId,
        message: `Event ${eventId} is already claimed by consumer ${CONSUMER}`
      });
    });

    it('lets two consumers claim the same event id independently', async () => {
      const eventId = uuidv7();

      await repository.claim('consumer-a', eventId);
      await repository.claim('consumer-b', eventId);

      expect(await repository.has('consumer-a', eventId)).toBe(true);
      expect(await repository.has('consumer-b', eventId)).toBe(true);
    });

    it('records an explicit processedAt date', async () => {
      const eventId = uuidv7();
      const processedAt = new Date('2026-11-16T12:00:00.000Z');

      await repository.claim(CONSUMER, eventId, processedAt);

      const doc = await db
        .collection<{
          _id: string;
          consumer: string;
          eventId: string;
          processedAt: Date;
        }>('processed_events')
        .findOne({ _id: `${CONSUMER}#${eventId}` });
      expect(doc).toEqual({
        _id: `${CONSUMER}#${eventId}`,
        consumer: CONSUMER,
        eventId,
        processedAt
      });
    });
  });

  describe('has', () => {
    it('returns false when the event id was never claimed', async () => {
      const eventId = uuidv7();

      const exists = await repository.has(CONSUMER, eventId);

      expect(exists).toBe(false);
    });

    it('returns false for a different consumer than the one that claimed', async () => {
      const eventId = uuidv7();
      await repository.claim('consumer-a', eventId);

      const exists = await repository.has('consumer-b', eventId);

      expect(exists).toBe(false);
    });
  });

  describe('claimAll', () => {
    it('records every event id once', async () => {
      const eventIds = [uuidv7(), uuidv7(), uuidv7()];

      await repository.claimAll(CONSUMER, eventIds);

      for (const eventId of eventIds) {
        expect(await repository.has(CONSUMER, eventId)).toBe(true);
      }
      expect(await repository.count()).toBe(3);
      const [claim] = await db.collection('processed_events').find().toArray();
      expect(claim).toMatchObject({
        consumer: CONSUMER,
        processedAt: expect.any(Date) as Date
      });
    });

    it('names the event id that was already claimed', async () => {
      const [first, taken, last] = [uuidv7(), uuidv7(), uuidv7()] as const;
      await repository.claim(CONSUMER, taken);

      const lost: unknown = await repository
        .claimAll(CONSUMER, [first, taken, last])
        .catch((error: unknown) => error);

      expect(lost).toBeInstanceOf(EventAlreadyClaimedException);
      expect(lost).toMatchObject({ consumer: CONSUMER, eventId: taken });
    });

    it('records nothing when there is nothing to claim', async () => {
      await repository.claimAll(CONSUMER, []);

      expect(await repository.count()).toBe(0);
    });

    it('takes part in the unit of work', async () => {
      await expect(
        unitOfWork.run(async () => {
          await repository.claimAll(CONSUMER, [uuidv7(), uuidv7()]);
          throw new RollbackError('aborted transaction');
        })
      ).rejects.toBeInstanceOf(RollbackError);

      expect(await repository.count()).toBe(0);
    });
  });

  describe('hasAll', () => {
    it('is true only when the consumer claimed every event id', async () => {
      const [first, second] = [uuidv7(), uuidv7()] as const;
      await repository.claimAll(CONSUMER, [first, second]);
      await repository.claim('consumer-b', first);

      expect(await repository.hasAll(CONSUMER, [first, second])).toBe(true);
      expect(await repository.hasAll(CONSUMER, [first, first])).toBe(true);
      expect(await repository.hasAll(CONSUMER, [])).toBe(true);
      expect(await repository.hasAll(CONSUMER, [first, uuidv7()])).toBe(false);
      expect(await repository.hasAll('consumer-b', [first, second])).toBe(
        false
      );
    });
  });

  describe('findClaimed', () => {
    it('gives the event ids of the consumer that start with the prefix', async () => {
      await repository.claimAll(CONSUMER, [
        'watering@crops:a@1',
        'watering@crops:a@2',
        'watering@crops:ab@1',
        'watering@crops:b@1'
      ]);
      await repository.claim('consumer-b', 'watering@crops:a@3');

      expect(
        await repository.findClaimed(CONSUMER, 'watering@crops:a@')
      ).toEqual(['watering@crops:a@1', 'watering@crops:a@2']);
      expect(
        await repository.findClaimed(CONSUMER, 'watering@crops:c@')
      ).toEqual([]);
    });

    it('takes the characters of the prefix literally', async () => {
      await repository.claimAll(CONSUMER, ['a.c@1', 'abc@1']);

      expect(await repository.findClaimed(CONSUMER, 'a.c')).toEqual(['a.c@1']);
      expect(await repository.findClaimed(CONSUMER, '.*')).toEqual([]);
    });
  });

  it('finds the claims of its own unit of work before they are committed', async () => {
    const eventIds = ['one@1', 'one@2'];

    const [areClaimed, found] = await unitOfWork.run(async () => {
      await repository.claimAll(CONSUMER, eventIds);

      return [
        await repository.hasAll(CONSUMER, eventIds),
        await repository.findClaimed(CONSUMER, 'one@')
      ] as const;
    });

    expect(areClaimed).toBe(true);
    expect(found).toEqual(eventIds);
  });

  describe('query plans', () => {
    it.each([
      [
        'several event ids',
        () => repository.hasAll(CONSUMER, ['one@1', 'two@1'])
      ],
      ['a prefix', () => repository.findClaimed(CONSUMER, 'one@')]
    ])('looks up %s in the index of the key', async (_label, read) => {
      await repository.claimAll(CONSUMER, ['one@1', 'one@2', 'two@1']);
      await repository.claimAll(
        'consumer-b',
        Array.from({ length: 20 }, () => uuidv7())
      );

      const { stages, totalKeysExamined } = await executionOfTheOnlyFind(
        'processed_events',
        read
      );

      expect(stages).toContainEqual({ stage: 'IXSCAN', indexName: '_id_' });
      expect(stages.map(({ stage }) => stage)).not.toContain('COLLSCAN');
      expect(totalKeysExamined).toBeLessThanOrEqual(4);
    });
  });

  describe('count', () => {
    it('returns zero on an empty collection', async () => {
      const total = await repository.count();

      expect(total).toBe(0);
    });

    it('accurately counts claimed events', async () => {
      await repository.claim(CONSUMER, uuidv7());
      await repository.claim(CONSUMER, uuidv7());

      const total = await repository.count();

      expect(total).toBe(2);
    });
  });

  describe('transactional participation', () => {
    it('rolls back event claim when unit of work throws an error', async () => {
      const eventId = uuidv7();

      await expect(
        unitOfWork.run(async () => {
          await repository.claim(CONSUMER, eventId);
          throw new RollbackError('aborted transaction');
        })
      ).rejects.toBeInstanceOf(RollbackError);

      const exists = await repository.has(CONSUMER, eventId);
      expect(exists).toBe(false);
    });

    it('commits event claim when unit of work succeeds', async () => {
      const eventId = uuidv7();

      await unitOfWork.run(async () => {
        await repository.claim(CONSUMER, eventId);
      });

      const exists = await repository.has(CONSUMER, eventId);
      expect(exists).toBe(true);
    });
  });

  describe('TTL index', () => {
    it('verifies that the TTL index exists with expireAfterSeconds 3024000', async () => {
      const indexes = await db.collection('processed_events').indexes();
      const ttlIndex = indexes.find(
        (idx) => idx.name === 'processed_events_processedAt_ttl'
      );

      expect(ttlIndex).toBeDefined();
      expect(ttlIndex?.key).toEqual({ processedAt: 1 });
      expect(ttlIndex?.expireAfterSeconds).toBe(3024000);
    });
  });

  describe('claimTtlSeconds', () => {
    const TTL_INDEX = 'processed_events_processedAt_ttl';

    // Indexes survive the reset, so drop the collection: the next test then
    // starts again from exactly what the migration creates.
    afterEach(async () => {
      const [existing] = await db
        .listCollections({ name: 'processed_events' })
        .toArray();
      if (existing) await db.collection('processed_events').drop();
    });

    it('reads how long claims last from the TTL index the migration creates', async () => {
      await expect(repository.claimTtlSeconds()).resolves.toBe(3024000);
    });

    it('reads whichever TTL index expires the claims, whatever its name', async () => {
      const processedEvents = db.collection('processed_events');
      await processedEvents.dropIndex(TTL_INDEX);
      await processedEvents.createIndex(
        { processedAt: 1 },
        { name: 'claims_expire_hourly', expireAfterSeconds: 3600 },
        undefined
      );

      await expect(repository.claimTtlSeconds()).resolves.toBe(3600);
    });

    it('ignores TTL indexes on other fields', async () => {
      const processedEvents = db.collection('processed_events');
      await processedEvents.dropIndex(TTL_INDEX);
      await processedEvents.createIndex(
        { consumer: 1 },
        { name: 'unrelated_ttl', expireAfterSeconds: 3600 },
        undefined
      );

      await expect(repository.claimTtlSeconds()).resolves.toBeUndefined();
    });

    it('reports no TTL when the index is missing', async () => {
      await db.collection('processed_events').dropIndex(TTL_INDEX);

      await expect(repository.claimTtlSeconds()).resolves.toBeUndefined();
    });

    it('reports no TTL before the collection exists', async () => {
      await db.collection('processed_events').drop();

      await expect(repository.claimTtlSeconds()).resolves.toBeUndefined();
    });
  });
});
