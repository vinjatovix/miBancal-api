import type { Db } from 'mongodb';

export declare const up: (db: Db) => Promise<void>;
export declare const down: (db: Db) => Promise<void>;
