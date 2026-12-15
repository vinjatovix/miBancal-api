import type { Db } from 'mongodb';

import {
  USER_OWNED_RECORD_KINDS,
  type UserOwnedRecordKind
} from '../../../../src/Contexts/PersonalData/domain/index.js';
import { MongoOwnedRecordsEraser } from '../../../../src/Contexts/PersonalData/infrastructure/index.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { random } from '../../shared/fixtures/random.js';
import {
  countOwnedRecords,
  storeOwnedRecords
} from '../fixtures/ownedRecords.js';

const byText = (left: string, right: string): number =>
  left.localeCompare(right);

const KINDS_HELD_MANY_PER_OWNER: readonly UserOwnedRecordKind[] =
  USER_OWNED_RECORD_KINDS.filter((kind) => kind !== 'bookmarks');

describe('MongoOwnedRecordsEraser', () => {
  let context: DbTestContext;
  let db: Db;
  let eraser: MongoOwnedRecordsEraser;

  beforeAll(async () => {
    context = await createDbTestContext();
    db = context.db;
    eraser = new MongoOwnedRecordsEraser({ db });
  });

  beforeEach(async () => {
    await context.reset();
  });

  afterAll(async () => {
    await context.close();
  });

  describe.each(KINDS_HELD_MANY_PER_OWNER)('for %s', (kind) => {
    it('deletes at most the batch size of the owner records, never another owner', async () => {
      const owner = random.uuid();
      const other = random.uuid();
      await storeOwnedRecords(db, kind, owner, 3);
      await storeOwnedRecords(db, kind, other, 2);

      const batch = await eraser.eraseBatch(kind, owner, 2);

      expect(batch.deleted).toBe(2);
      expect(await countOwnedRecords(db, kind, owner)).toBe(1);
      expect(await countOwnedRecords(db, kind, other)).toBe(2);
    });
  });

  it.each(USER_OWNED_RECORD_KINDS)(
    'deletes no %s once the owner holds none',
    async (kind) => {
      const batch = await eraser.eraseBatch(kind, random.uuid(), 100);

      expect(batch).toEqual({ deleted: 0, likedPlantIds: [] });
    }
  );

  it('deletes the bookmarks of the owner, never those of another owner', async () => {
    const owner = random.uuid();
    const other = random.uuid();
    await storeOwnedRecords(db, 'bookmarks', owner, 1);
    await storeOwnedRecords(db, 'bookmarks', other, 1);

    const batch = await eraser.eraseBatch('bookmarks', owner, 100);

    expect(batch.deleted).toBe(1);
    expect(await countOwnedRecords(db, 'bookmarks', owner)).toBe(0);
    expect(await countOwnedRecords(db, 'bookmarks', other)).toBe(1);
  });

  it('names the plant of every deleted like', async () => {
    const owner = random.uuid();
    const plantIds = await storeOwnedRecords(db, 'plantLikes', owner, 3);

    const batch = await eraser.eraseBatch('plantLikes', owner, 100);

    expect([...batch.likedPlantIds].sort(byText)).toEqual(
      [...plantIds].sort(byText)
    );
  });

  it('names no plant for kinds other than likes', async () => {
    const owner = random.uuid();
    await storeOwnedRecords(db, 'bookmarks', owner, 1);

    const batch = await eraser.eraseBatch('bookmarks', owner, 100);

    expect(batch.likedPlantIds).toEqual([]);
  });

  it('sees records of the owner in any kind until every one is gone', async () => {
    const owner = random.uuid();
    await storeOwnedRecords(db, 'reminders', owner, 1);
    await storeOwnedRecords(db, 'locations', random.uuid(), 1);

    expect(await eraser.holdsAny(owner)).toBe(true);

    await eraser.eraseBatch('reminders', owner, 100);

    expect(await eraser.holdsAny(owner)).toBe(false);
  });
});
