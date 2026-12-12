// Every bed stores its shape; existing beds are rectangles. The version goes
// up so cached beds revalidate and pick up `shape`, while the audit fields,
// which record the grower's own edits, stay as they are. Both directions are
// idempotent.
const BEDS = 'beds';

const bumpVersion = { $add: [{ $ifNull: ['$version', 0] }, 1] };

export const up = async (db) => {
  await db
    .collection(BEDS)
    .updateMany({ shape: { $exists: false } }, [
      { $set: { shape: { kind: 'rectangle' }, version: bumpVersion } }
    ]);
};

// An older build would treat a round bed as a square and place crops in its
// corners, so nothing is changed while one is stored.
export const down = async (db) => {
  const beds = db.collection(BEDS);
  const circles = await beds.countDocuments({ 'shape.kind': 'circle' });

  if (circles > 0) {
    throw new Error(
      `Cannot revert ${BEDS}: ${circles} beds are round and have no older form`
    );
  }

  await beds.updateMany({ shape: { $exists: true } }, [
    { $set: { version: bumpVersion } },
    { $unset: 'shape' }
  ]);
};
