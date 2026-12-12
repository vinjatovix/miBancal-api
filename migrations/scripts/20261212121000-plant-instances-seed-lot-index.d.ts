// Types for the tests: migrate-mongo only loads the `.js` migrations.
import type { Db } from 'mongodb';

export type SeedLotIndexOptions = {
  name: string;
  partialFilterExpression: Record<string, unknown>;
};

export type SeedLotIndexCollection = {
  createIndex(
    key: Record<string, 1>,
    options: SeedLotIndexOptions
  ): Promise<string>;
  dropIndex(name: string): Promise<unknown>;
};

export type SeedLotIndexDb = {
  collection(name: string): SeedLotIndexCollection;
};

// A real `Db` too: repository tests run it to get the production index.
export declare const up: (db: SeedLotIndexDb | Db) => Promise<void>;
export declare const down: (db: SeedLotIndexDb | Db) => Promise<void>;
