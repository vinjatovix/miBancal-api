// A crop reminder now targets a set of crops of its bed; a reminder planned
// for one crop becomes a set of one. Both directions are idempotent. The
// version goes up so cached representations of the old shape revalidate.
const REMINDERS = 'reminders';
const SYSTEM_ACTOR = 'system';

const audited = (changes) => ({
  ...changes,
  version: { $add: [{ $ifNull: ['$version', 0] }, 1] },
  'metadata.updatedAt': new Date(),
  'metadata.updatedBy': SYSTEM_ACTOR
});

export const up = async (db) => {
  await db.collection(REMINDERS).updateMany({ scope: 'instance' }, [
    {
      $set: audited({
        scope: 'crops',
        plantInstanceIds: ['$plantInstanceId']
      })
    },
    { $unset: 'plantInstanceId' }
  ]);
};

// A set of several crops has no single-crop form, so nothing is changed when
// one is stored.
export const down = async (db) => {
  const reminders = db.collection(REMINDERS);
  const sets = await reminders.countDocuments({
    scope: 'crops',
    'plantInstanceIds.1': { $exists: true }
  });

  if (sets > 0) {
    throw new Error(
      `Cannot revert ${REMINDERS}: ${sets} crop reminders hold more than one crop`
    );
  }

  await reminders.updateMany({ scope: 'crops' }, [
    {
      $set: audited({
        scope: 'instance',
        plantInstanceId: { $first: '$plantInstanceIds' }
      })
    },
    { $unset: 'plantInstanceIds' }
  ]);
};
