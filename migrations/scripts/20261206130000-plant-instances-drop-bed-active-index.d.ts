import type { Db } from 'mongodb';

export type IndexCollection = {
  createIndex(
    key: Record<string, number>,
    options: { name: string }
  ): Promise<string>;
  dropIndex(name: string): Promise<unknown>;
};

export type IndexDb = {
  collection(name: string): IndexCollection;
};

export declare const up: (db: IndexDb | Db) => Promise<void>;
export declare const down: (db: IndexDb | Db) => Promise<void>;
