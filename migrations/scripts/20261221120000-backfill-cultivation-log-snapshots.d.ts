import type { Db } from 'mongodb';

export type MigrationDb = Db;

export declare const up: (db: MigrationDb) => Promise<void>;
export declare const down: (db: MigrationDb) => Promise<void>;
