export type CopiedDocument = {
  /** The stored BSON, without any conversion. */
  bytes: Uint8Array;
  fields: () => Record<string, unknown>;
};

export type CopiedCollection = {
  name: string;
  documents: readonly CopiedDocument[];
  /** Options and indexes, as canonical Extended JSON. */
  metadata: string;
};

export type DatabaseSnapshot = {
  database: string;
  serverVersion: string;
  collections: readonly CopiedCollection[];
};

export interface SnapshotReader {
  /** Every collection, at one single moment. */
  read(signal: AbortSignal): Promise<DatabaseSnapshot>;
}
