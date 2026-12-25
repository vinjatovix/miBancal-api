import {
  type CopyContent,
  type PackagedCollection,
  summarizeCollection
} from '../../../../src/Contexts/Backups/application/index.js';
import {
  type CollectionSummary,
  CopyManifest,
  type CopyManifestPrimitives,
  type RecordCountsPrimitives
} from '../../../../src/Contexts/Backups/domain/index.js';

export const collectionSummary = (
  overrides: Partial<CollectionSummary> = {}
): CollectionSummary => ({
  name: 'users',
  documents: 1,
  indexes: 1,
  sha256: 'a'.repeat(64),
  ...overrides
});

export const manifestPrimitives = (
  overrides: Partial<CopyManifestPrimitives> = {}
): CopyManifestPrimitives => ({
  formatVersion: 1,
  createdAt: '2026-12-25T03:15:00.000Z',
  database: 'agro',
  serverVersion: '8.0.40',
  appVersion: '2.1.0',
  collections: [collectionSummary()],
  ...overrides
});

export const recordCounts = (
  overrides: Partial<RecordCountsPrimitives> = {}
): RecordCountsPrimitives => ({
  accounts: 100,
  locations: 100,
  beds: 100,
  plants: 100,
  ...overrides
});

/** A BSON document with one field, `n`, of type int32. */
export const bsonDocument = (value: number): Uint8Array => {
  const bytes = Buffer.alloc(12);
  bytes.writeInt32LE(12, 0);
  bytes.write('\u0010n\u0000', 4, 'latin1');
  bytes.writeInt32LE(value, 7);

  return new Uint8Array(bytes);
};

export const packagedCollection = (
  overrides: Partial<PackagedCollection> = {}
): PackagedCollection => ({
  name: 'users',
  documents: [bsonDocument(1), bsonDocument(2)],
  metadata: JSON.stringify({ options: {}, indexes: [{ name: '_id_' }] }),
  ...overrides
});

export const copyContent = (
  collections: PackagedCollection[] = [
    packagedCollection(),
    packagedCollection({ name: 'empty', documents: [] })
  ]
): CopyContent => ({
  manifest: CopyManifest.fromPrimitives(
    manifestPrimitives({ collections: collections.map(summarizeCollection) })
  ),
  collections
});
