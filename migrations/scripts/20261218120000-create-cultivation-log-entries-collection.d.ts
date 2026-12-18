import type { Db } from 'mongodb';

export type CultivationLogEntriesMigrationIndex = {
  name: string;
  key: Record<string, number>;
};

export type CultivationLogEntriesMigrationCollection = {
  indexes(): Promise<CultivationLogEntriesMigrationIndex[]>;
  createIndex(
    key: Record<string, number>,
    options: { name: string }
  ): Promise<string>;
  dropIndex(name: string): Promise<unknown>;
};

export type CultivationLogEntriesMigrationDb = {
  collection(name: string): CultivationLogEntriesMigrationCollection;
  createCollection?(name: string): Promise<unknown>;
};

export declare const up: (
  db: CultivationLogEntriesMigrationDb | Db
) => Promise<void>;
export declare const down: (
  db: CultivationLogEntriesMigrationDb | Db
) => Promise<void>;
