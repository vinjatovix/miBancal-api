// The emergence model of a pest moves from one list of thresholds to a list of
// flights; every stored model becomes a single flight with the same figures.
// The version goes up so cached representations of the old shape revalidate.
const ANOMALIES = 'anomalies';
const SYSTEM_USER = 'system';

const stamped = (fields) => ({
  $set: {
    ...fields,
    version: { $add: [{ $ifNull: ['$version', 0] }, 1] },
    'metadata.updatedAt': new Date(),
    'metadata.updatedBy': SYSTEM_USER
  }
});

export const up = async (db) => {
  await db
    .collection(ANOMALIES)
    .updateMany({ 'emergence.thresholds': { $exists: true } }, [
      stamped({
        'emergence.flights': [{ thresholds: '$emergence.thresholds' }]
      }),
      { $unset: 'emergence.thresholds' }
    ]);
};

const slugsWithSeveralFlights = async (anomalies) => {
  const documents = await anomalies
    .find(
      { 'emergence.flights.1': { $exists: true } },
      { projection: { _id: 0, slug: 1 } }
    )
    .toArray();
  return documents.map(({ slug }) => slug);
};

export const down = async (db) => {
  const anomalies = db.collection(ANOMALIES);
  const slugs = await slugsWithSeveralFlights(anomalies);
  if (slugs.length > 0) {
    throw new Error(
      `Cannot fold several flights into one list of thresholds: ${slugs.join(', ')}`
    );
  }
  await anomalies.updateMany({ 'emergence.flights': { $exists: true } }, [
    stamped({
      'emergence.thresholds': {
        $arrayElemAt: ['$emergence.flights.thresholds', 0]
      }
    }),
    { $unset: 'emergence.flights' }
  ]);
};
