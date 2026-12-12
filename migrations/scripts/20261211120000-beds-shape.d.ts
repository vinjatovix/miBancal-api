import type { Db } from 'mongodb';

export type BedsShapeCollection = {
  countDocuments(filter: Record<string, unknown>): Promise<number>;
  updateMany(
    filter: Record<string, unknown>,
    update: Record<string, unknown>[]
  ): Promise<unknown>;
};

export type BedsShapeDb = {
  collection(name: string): BedsShapeCollection;
};

export declare const up: (db: BedsShapeDb | Db) => Promise<void>;
export declare const down: (db: BedsShapeDb | Db) => Promise<void>;
