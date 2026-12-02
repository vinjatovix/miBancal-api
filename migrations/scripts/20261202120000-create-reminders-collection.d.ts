import type { Db } from 'mongodb';

export type MigrationIndex = {
  name: string;
  key: Record<string, number>;
};

export type MigrationCollection = {
  indexes(): Promise<MigrationIndex[]>;
  createIndex(
    key: Record<string, number>,
    options: { name: string }
  ): Promise<string>;
  dropIndex(name: string): Promise<unknown>;
};

export type MigrationDb = {
  collection(name: string): MigrationCollection;
  createCollection?(name: string): Promise<unknown>;
};

export declare const up: (db: MigrationDb | Db) => Promise<void>;
export declare const down: (db: MigrationDb | Db) => Promise<void>;
