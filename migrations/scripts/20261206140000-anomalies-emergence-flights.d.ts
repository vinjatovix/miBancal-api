import type { Db } from 'mongodb';

export type EmergenceMigrationDocument = { slug?: string };

export type EmergenceMigrationCollection = {
  find(
    filter: Record<string, unknown>,
    options?: Record<string, unknown>
  ): { toArray(): Promise<EmergenceMigrationDocument[]> };
  updateMany(
    filter: Record<string, unknown>,
    update: Record<string, unknown>[]
  ): Promise<unknown>;
};

export type EmergenceMigrationDb = {
  collection(name: string): EmergenceMigrationCollection;
};

export declare const up: (db: EmergenceMigrationDb | Db) => Promise<void>;
export declare const down: (db: EmergenceMigrationDb | Db) => Promise<void>;
