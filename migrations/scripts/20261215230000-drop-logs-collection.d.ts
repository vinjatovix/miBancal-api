import type { Db } from 'mongodb';

export type DropLogsMigrationCollection = {
  drop(): Promise<boolean>;
  createIndex(
    key: Record<string, number>,
    options: { name: string; expireAfterSeconds: number }
  ): Promise<string>;
};

export type DropLogsMigrationDb = {
  collection(name: string): DropLogsMigrationCollection;
};

export declare const up: (db: DropLogsMigrationDb | Db) => Promise<void>;
export declare const down: (db: DropLogsMigrationDb | Db) => Promise<void>;
