import type { Binary, Db } from 'mongodb';

import type { ErasableRecordKind } from '../../../../src/Contexts/PersonalData/domain/index.js';
import { PERSONAL_DATA_INVENTORY } from '../../../../src/Contexts/PersonalData/infrastructure/index.js';
import { toMongoId } from '../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import { random } from '../../shared/fixtures/random.js';

type OwnedRecordDocument = {
  _id: string | Binary;
  plantId?: string | Binary;
};

export const KINDS_HELD_ONCE: readonly ErasableRecordKind[] = [
  'bookmarks',
  'invitationQuota'
];

const uniqueFieldsOf = (kind: ErasableRecordKind): Record<string, unknown> => {
  if (kind === 'heldAccesses') return { locationId: toMongoId(random.uuid()) };
  if (kind === 'grantedAccesses') {
    return {
      locationId: toMongoId(random.uuid()),
      editorId: toMongoId(random.uuid())
    };
  }
  if (kind === 'sentInvitations') {
    return {
      locationId: toMongoId(random.uuid()),
      email: random.email(),
      expiresAt: new Date('2099-01-01T00:00:00.000Z')
    };
  }
  if (kind === 'sessions') {
    return { expiresAt: new Date('2099-01-01T00:00:00.000Z') };
  }
  return {};
};

/**
 * Stores `count` bare records of `kind` held by `userId`: only the fields
 * the erasure reads (`_id`, the one that names the account, and `plantId` for
 * likes), since it selects by holder alone, whatever the record's state.
 */
export const storeOwnedRecords = async (
  db: Db,
  kind: ErasableRecordKind,
  userId: string,
  count: number
): Promise<string[]> => {
  if (KINDS_HELD_ONCE.includes(kind) && count > 1)
    throw new TypeError(`An account holds a single record of ${kind}`);
  const { collection, holderField } = PERSONAL_DATA_INVENTORY[kind];
  const plantIds = Array.from({ length: count }, () => random.uuid());

  await db.collection<OwnedRecordDocument>(collection).insertMany(
    plantIds.map((plantId) => ({
      _id: toMongoId(random.uuid()),
      ...uniqueFieldsOf(kind),
      [holderField]: toMongoId(userId),
      ...(kind === 'plantLikes' && { plantId: toMongoId(plantId) })
    }))
  );

  return kind === 'plantLikes' ? plantIds : [];
};

export const countOwnedRecords = (
  db: Db,
  kind: ErasableRecordKind,
  userId: string
): Promise<number> => {
  const { collection, holderField } = PERSONAL_DATA_INVENTORY[kind];

  return db
    .collection(collection)
    .countDocuments({ [holderField]: toMongoId(userId) });
};
