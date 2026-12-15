import type { Db } from 'mongodb';

export type GreenhousesMigrationIndex = {
  name: string;
  key: Record<string, number>;
};

export type GreenhousesMigrationCollection = {
  indexes(): Promise<GreenhousesMigrationIndex[]>;
  createIndex(
    key: Record<string, number>,
    options: { name: string }
  ): Promise<string>;
  dropIndex(name: string): Promise<unknown>;
};

export type GreenhousesMigrationDb = {
  collection(name: string): GreenhousesMigrationCollection;
  createCollection?(name: string): Promise<unknown>;
};

export declare const up: (db: GreenhousesMigrationDb | Db) => Promise<void>;
export declare const down: (db: GreenhousesMigrationDb | Db) => Promise<void>;
