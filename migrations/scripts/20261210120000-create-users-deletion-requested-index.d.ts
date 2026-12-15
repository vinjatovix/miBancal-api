// Types for the tests: migrate-mongo only loads the `.js` migrations.
import type { Db } from 'mongodb';

export type DeletionRequestedIndexOptions = {
  name: string;
  partialFilterExpression: Record<string, unknown>;
};

export type DeletionRequestedIndexCollection = {
  createIndex(
    key: Record<string, 1>,
    options: DeletionRequestedIndexOptions
  ): Promise<string>;
  dropIndex(name: string): Promise<unknown>;
};

export type DeletionRequestedIndexDb = {
  collection(name: string): DeletionRequestedIndexCollection;
};

// A real `Db` too: repository tests run it to get the production index.
export declare const up: (db: DeletionRequestedIndexDb | Db) => Promise<void>;
export declare const down: (db: DeletionRequestedIndexDb | Db) => Promise<void>;
