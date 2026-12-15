import type { Binary, Db } from 'mongodb';

import type { UserOwnedRecordKind } from '../../../../src/Contexts/PersonalData/domain/index.js';
import { USER_OWNED_COLLECTIONS } from '../../../../src/Contexts/PersonalData/infrastructure/index.js';
import { toMongoId } from '../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import { random } from '../../shared/fixtures/random.js';

type OwnedRecordDocument = {
  _id: string | Binary;
  userId: string | Binary;
  plantId?: string | Binary;
};

/**
 * Stores `count` bare records of `kind` owned by `userId`: only the fields
 * the erasure reads (`_id`, `userId`, and `plantId` for likes), since it
 * selects by owner alone, whatever the record's state. Bookmarks are one
 * document per owner (unique `userId`), so `count` must be 1 for them.
 */
export const storeOwnedRecords = async (
  db: Db,
  kind: UserOwnedRecordKind,
  userId: string,
  count: number
): Promise<string[]> => {
  if (kind === 'bookmarks' && count > 1)
    throw new TypeError('An owner holds a single bookmarks document');
  const plantIds = Array.from({ length: count }, () => random.uuid());

  await db
    .collection<OwnedRecordDocument>(USER_OWNED_COLLECTIONS[kind])
    .insertMany(
      plantIds.map((plantId) => ({
        _id: toMongoId(random.uuid()),
        userId: toMongoId(userId),
        ...(kind === 'plantLikes' && { plantId: toMongoId(plantId) })
      }))
    );

  return kind === 'plantLikes' ? plantIds : [];
};

export const countOwnedRecords = (
  db: Db,
  kind: UserOwnedRecordKind,
  userId: string
): Promise<number> =>
  db
    .collection(USER_OWNED_COLLECTIONS[kind])
    .countDocuments({ userId: toMongoId(userId) });
