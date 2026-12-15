import type { Db } from 'mongodb';

export type SeedLotsMigrationIndex = {
  name: string;
  key: Record<string, number>;
};

export type SeedLotsMigrationCollection = {
  indexes(): Promise<SeedLotsMigrationIndex[]>;
  createIndex(
    key: Record<string, number>,
    options: { name: string }
  ): Promise<string>;
  dropIndex(name: string): Promise<unknown>;
};

export type SeedLotsMigrationDb = {
  collection(name: string): SeedLotsMigrationCollection;
  createCollection?(name: string): Promise<unknown>;
};

export declare const up: (db: SeedLotsMigrationDb | Db) => Promise<void>;
export declare const down: (db: SeedLotsMigrationDb | Db) => Promise<void>;
