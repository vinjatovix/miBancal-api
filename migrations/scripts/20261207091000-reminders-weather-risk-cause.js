// The outlook list of weather-driven anomaly risks is renamed, so the reminder
// cause that points at it follows. Both directions are idempotent. The version
// goes up so cached representations of the old cause revalidate.
const REMINDERS = 'reminders';
const SYSTEM_ACTOR = 'system';
const OLD_ENTRY = 'favourableConditions';
const NEW_ENTRY = 'weatherRisk';

const renameOutlookEntry = async (db, from, to) => {
  await db.collection(REMINDERS).updateMany({ 'cause.outlookEntry': from }, [
    {
      $set: {
        'cause.outlookEntry': to,
        version: { $add: [{ $ifNull: ['$version', 0] }, 1] },
        'metadata.updatedAt': new Date(),
        'metadata.updatedBy': SYSTEM_ACTOR
      }
    }
  ]);
};

export const up = async (db) => renameOutlookEntry(db, OLD_ENTRY, NEW_ENTRY);

export const down = async (db) => renameOutlookEntry(db, NEW_ENTRY, OLD_ENTRY);
