// The favourable-conditions block of diseases and pests gives way to a risk
// season and infection criteria, curated afresh: the old ranges are not copied.
// The version goes up so cached representations of the old shape revalidate.
const ANOMALIES = 'anomalies';
const SYSTEM_USER = 'system';

export const up = async (db) => {
  await db
    .collection(ANOMALIES)
    .updateMany({ favourableConditions: { $exists: true } }, [
      {
        $set: {
          version: { $add: [{ $ifNull: ['$version', 0] }, 1] },
          'metadata.updatedAt': new Date(),
          'metadata.updatedBy': SYSTEM_USER
        }
      },
      { $unset: 'favourableConditions' }
    ]);
};

// Code from before this change reads sheets without the block, so going down
// is safe; the removed ranges come back only from the backup dump.
export const down = async () => {
  console.warn(
    'The favourable conditions removed from anomalies are not rebuilt: restore them from the backup dump if needed'
  );
};
