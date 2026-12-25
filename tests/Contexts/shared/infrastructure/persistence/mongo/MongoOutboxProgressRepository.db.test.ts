import type { Binary, Collection, CollectionInfo, Document } from 'mongodb';

import { up as createOutboxWithIndexes } from '../../../../../../migrations/scripts/20261114120000-create-outbox-collection.js';
import { MongoOutboxProgressRepository } from '../../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoOutboxProgressRepository.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';

let context: DbTestContext;
let repository: MongoOutboxProgressRepository;

const progressCollection = (): Collection<Document & { _id: string }> =>
  context.db.collection<Document & { _id: string }>('outbox_progress');

beforeAll(async () => {
  context = await createDbTestContext();
  repository = new MongoOutboxProgressRepository({ db: context.db });
});

beforeEach(async () => {
  await context.reset();
});

const dropOutbox = async (): Promise<void> => {
  await context.db.dropCollection('outbox');
};

afterAll(async () => {
  await dropOutbox();
  await createOutboxWithIndexes(context.db);
  await context.close();
});

describe('MongoOutboxProgressRepository', () => {
  it('returns an empty progress before anything is saved', async () => {
    const progress = await repository.load();

    expect(progress).toEqual({});
  });

  it('round-trips the resume token and the high-water mark', async () => {
    const resumeToken = { _data: 'resume-token-1' };
    const lastForwardedId = '019316b0-0000-7000-8000-000000000001';

    await repository.save({ resumeToken, lastForwardedId });
    const progress = await repository.load();

    expect(progress.resumeToken).toEqual(resumeToken);
    expect(progress.lastForwardedId).toBe(lastForwardedId);
  });

  it('keeps a single document when saved repeatedly', async () => {
    await repository.save({
      resumeToken: { _data: 'first' },
      lastForwardedId: 'id-1'
    });
    await repository.save({
      resumeToken: { _data: 'second' },
      lastForwardedId: 'id-2'
    });

    const count = await progressCollection().countDocuments();
    const progress = await repository.load();

    expect(count).toBe(1);
    expect(progress.resumeToken).toEqual({ _data: 'second' });
    expect(progress.lastForwardedId).toBe('id-2');
  });

  it('omits absent fields instead of persisting null', async () => {
    await repository.save({ lastForwardedId: 'id-only' });

    const stored = await progressCollection().findOne({ _id: 'singleton' });

    expect(stored).not.toBeNull();
    expect(stored).not.toHaveProperty('resumeToken');
    expect(stored?.lastForwardedId).toBe('id-only');
  });

  it('clears a previously stored field on a later save that omits it', async () => {
    await repository.save({
      resumeToken: { _data: 'present' },
      lastForwardedId: 'id-1'
    });
    await repository.save({ lastForwardedId: 'id-2' });

    const stored = await progressCollection().findOne({ _id: 'singleton' });

    expect(stored).not.toHaveProperty('resumeToken');
    expect(stored?.lastForwardedId).toBe('id-2');
  });

  describe('identity of the outbox collection', () => {
    const progress = {
      resumeToken: { _data: 'position' },
      lastForwardedId: 'id-1'
    };

    const createOutbox = async (): Promise<void> => {
      await dropOutbox();
      await context.db.createCollection('outbox');
    };

    const storedProgress = (): Promise<Document | null> =>
      progressCollection().findOne({ _id: 'singleton' });

    const outboxUuid = async (): Promise<string> => {
      const [outbox] = await context.db
        .listCollections({ name: 'outbox' })
        .toArray();
      return (outbox as CollectionInfo).info?.uuid?.toString('hex') ?? '';
    };

    beforeEach(async () => {
      await createOutbox();
      repository = new MongoOutboxProgressRepository({ db: context.db });
    });

    it('saves the position with the identity of its collection', async () => {
      await repository.load();
      await repository.save(progress);

      const stored = await storedProgress();
      expect((stored?.collectionUuid as Binary).toString('hex')).toBe(
        await outboxUuid()
      );
      await expect(repository.load()).resolves.toEqual(progress);
    });

    it('reports a position of a collection that was created again, without giving it', async () => {
      await repository.load();
      await repository.save(progress);
      await createOutbox();

      await expect(repository.load()).resolves.toEqual({
        lastForwardedId: 'id-1',
        isPositionOfOtherCollection: true
      });
    });

    it('does not give the identity of a new collection to a position of the old one', async () => {
      await repository.load();
      const oldUuid = await outboxUuid();
      await createOutbox();
      await repository.save(progress);

      const stored = await storedProgress();
      expect((stored?.collectionUuid as Binary).toString('hex')).toBe(oldUuid);
    });

    it('keeps a position without identity, and the next save adds it', async () => {
      await progressCollection().insertOne({ _id: 'singleton', ...progress });

      await expect(repository.load()).resolves.toEqual(progress);
      await repository.save(progress);

      expect(await storedProgress()).toHaveProperty('collectionUuid');
    });

    it('keeps the position when the collection does not exist yet', async () => {
      await repository.load();
      await repository.save(progress);
      await dropOutbox();

      await expect(repository.load()).resolves.toEqual(progress);
      await repository.save(progress);

      expect(await storedProgress()).not.toHaveProperty('collectionUuid');
    });

    it('discards the position and its identity, and keeps the last sent event', async () => {
      await repository.load();
      await repository.save(progress);

      await repository.discard();

      expect(await storedProgress()).toEqual({
        _id: 'singleton',
        lastForwardedId: 'id-1',
        updatedAt: expect.any(Date) as Date
      });
      await expect(repository.load()).resolves.toEqual({
        lastForwardedId: 'id-1'
      });
    });

    it('stores nothing when there is no position to discard', async () => {
      await repository.discard();

      expect(await storedProgress()).toBeNull();
    });

    it('does not load when the identity cannot be read', async () => {
      const failure = new TypeError('no primary');
      const db = Object.create(context.db) as typeof context.db;
      jest.spyOn(db, 'listCollections').mockImplementation(() => {
        throw failure;
      });

      await expect(
        new MongoOutboxProgressRepository({ db }).load()
      ).rejects.toBe(failure);
    });
  });
});
