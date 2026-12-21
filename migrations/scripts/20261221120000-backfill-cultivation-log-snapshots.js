// Backfill historical snapshots for cultivation log entries created before Iteration 72b.
// Adds bedName and locationId from the associated bed, and cropsSnapshot from the plant instance.
// Tolerates missing/already-deleted beds and crops gracefully.

const isPresent = (value) => value !== undefined && value !== null;

const extractBedName = (bed) => {
  if (!isPresent(bed?.name)) return undefined;
  if (typeof bed.name === 'string') return bed.name;
  return bed.name.value ?? String(bed.name);
};

const extractCropsSnapshot = (entry, crop) => {
  if (entry.scope === 'instance' && isPresent(crop?.plantId)) {
    return [
      {
        plantInstanceId: entry.plantInstanceId,
        plantId: crop.plantId
      }
    ];
  }
  return [];
};

const buildUpdateOp = (entry, bedsById, cropsById) => {
  const bed = isPresent(entry.bedId)
    ? bedsById.get(String(entry.bedId))
    : undefined;
  const crop = isPresent(entry.plantInstanceId)
    ? cropsById.get(String(entry.plantInstanceId))
    : undefined;

  const setFields = {
    cropsSnapshot: extractCropsSnapshot(entry, crop)
  };

  const bedName = extractBedName(bed);
  if (bedName !== undefined) {
    setFields.bedName = bedName;
  }

  if (isPresent(bed?.locationId)) {
    setFields.locationId = bed.locationId;
  }

  return {
    updateOne: {
      filter: { _id: entry._id },
      update: { $set: setFields }
    }
  };
};

export const up = async (db) => {
  const logEntriesCollection = db.collection('cultivation_log_entries');
  const bedsCollection = db.collection('beds');
  const plantInstancesCollection = db.collection('plant_instances');

  const entriesWithoutSnapshot = await logEntriesCollection
    .find(
      {
        $or: [
          { bedName: { $exists: false } },
          { cropsSnapshot: { $exists: false } }
        ]
      },
      {
        projection: {
          _id: 1,
          bedId: 1,
          scope: 1,
          plantInstanceId: 1
        }
      }
    )
    .toArray();

  if (entriesWithoutSnapshot.length === 0) return;

  const bedIds = [
    ...new Set(entriesWithoutSnapshot.map((e) => e.bedId).filter(isPresent))
  ];

  const plantInstanceIds = [
    ...new Set(
      entriesWithoutSnapshot.map((e) => e.plantInstanceId).filter(isPresent)
    )
  ];

  const beds = await bedsCollection
    .find(
      { _id: { $in: bedIds } },
      { projection: { _id: 1, name: 1, locationId: 1 } }
    )
    .toArray();
  const bedsById = new Map(beds.map((b) => [String(b._id), b]));

  const crops = await plantInstancesCollection
    .find(
      { _id: { $in: plantInstanceIds } },
      { projection: { _id: 1, plantId: 1 } }
    )
    .toArray();
  const cropsById = new Map(crops.map((c) => [String(c._id), c]));

  const ops = entriesWithoutSnapshot.map((entry) =>
    buildUpdateOp(entry, bedsById, cropsById)
  );

  if (ops.length > 0) {
    await logEntriesCollection.bulkWrite(ops, { ordered: false });
  }
};

export const down = async (db) => {
  await db
    .collection('cultivation_log_entries')
    .updateMany(
      {},
      { $unset: { bedName: '', locationId: '', cropsSnapshot: '' } }
    );
};
