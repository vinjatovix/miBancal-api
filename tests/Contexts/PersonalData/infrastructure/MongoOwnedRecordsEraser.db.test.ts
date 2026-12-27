import type { Db } from 'mongodb';

import type { InvitedEmail } from '../../../../src/Contexts/Agro/LocationSharing/domain/entities/InvitedEmail.js';
import { MongoInvitedEmailRepository } from '../../../../src/Contexts/Agro/LocationSharing/infrastructure/persistence/MongoInvitedEmailRepository.js';
import { randomUserId } from '../../../../src/Contexts/Auth/domain/UserId.js';
import {
  ERASABLE_RECORD_KINDS,
  type ErasableRecordKind
} from '../../../../src/Contexts/PersonalData/domain/index.js';
import { MongoOwnedRecordsEraser } from '../../../../src/Contexts/PersonalData/infrastructure/index.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { InvitedEmailMother } from '../../Agro/LocationSharing/domain/mothers/InvitedEmailMother.js';
import { random } from '../../shared/fixtures/random.js';
import {
  countOwnedRecords,
  KINDS_HELD_ONCE,
  storeOwnedRecords
} from '../fixtures/ownedRecords.js';

const byText = (left: string, right: string): number =>
  left.localeCompare(right);

const KINDS_HELD_MANY_PER_OWNER: readonly ErasableRecordKind[] =
  ERASABLE_RECORD_KINDS.filter((kind) => !KINDS_HELD_ONCE.includes(kind));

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

  it.each(ERASABLE_RECORD_KINDS)(
    'deletes no %s once the owner holds none',
    async (kind) => {
      const batch = await eraser.eraseBatch(kind, random.uuid(), 100);

      expect(batch).toEqual({ deleted: 0, likedPlantIds: [] });
    }
  );

  it.each(KINDS_HELD_ONCE)(
    'deletes the %s of the account, never those of another',
    async (kind) => {
      const owner = random.uuid();
      const other = random.uuid();
      await storeOwnedRecords(db, kind, owner, 1);
      await storeOwnedRecords(db, kind, other, 1);

      const batch = await eraser.eraseBatch(kind, owner, 100);

      expect(batch.deleted).toBe(1);
      expect(await countOwnedRecords(db, kind, owner)).toBe(0);
      expect(await countOwnedRecords(db, kind, other)).toBe(1);
    }
  );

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

  it('sees an account that holds only a session', async () => {
    const owner = random.uuid();
    await storeOwnedRecords(db, 'sessions', owner, 1);

    expect(await eraser.holdsAny(owner)).toBe(true);
  });

  describe('the invitations of the account in the emails that others invited', () => {
    const storeEntry = async (
      entry: InvitedEmail = InvitedEmailMother.pending()
    ): Promise<InvitedEmail> => {
      await new MongoInvitedEmailRepository({ db }).replace(entry);
      return entry;
    };

    const storedEntry = ({ locationId, email }: InvitedEmail) =>
      new MongoInvitedEmailRepository({ db }).findStoredByLocationAndEmail(
        locationId,
        email
      );

    it.each([
      ['pending', InvitedEmailMother.pending],
      ['declined', InvitedEmailMother.declined]
    ])(
      'removes a %s one and keeps the entry, its email and its dates',
      async (_status, entryOf) => {
        const accountId = randomUserId();
        const entry = await storeEntry(entryOf(accountId));
        const foreign = await storeEntry();

        expect(await eraser.holdsAny(accountId)).toBe(true);
        expect(await eraser.detachInvitations(accountId, 100)).toBe(1);

        const { id, locationId, ownerId, email } = entry;
        expect(await storedEntry(entry)).toEqual(
          InvitedEmailMother.withoutInvitation({
            id,
            locationId,
            ownerId,
            email
          })
        );
        expect(await storedEntry(foreign)).toEqual(foreign);
        expect(await eraser.holdsAny(accountId)).toBe(false);
      }
    );

    it('removes at most the batch size, and none once there are none', async () => {
      const accountId = randomUserId();
      for (let index = 0; index < 3; index += 1) {
        await storeEntry(InvitedEmailMother.pending(accountId));
      }

      expect(await eraser.detachInvitations(accountId, 2)).toBe(2);
      expect(await eraser.detachInvitations(accountId, 2)).toBe(1);
      expect(await eraser.detachInvitations(accountId, 2)).toBe(0);
    });
  });
});
