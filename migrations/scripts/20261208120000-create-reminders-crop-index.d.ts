import type { Db } from 'mongodb';

export type PartialIndex = {
  name: string;
  key: Record<string, number>;
  partialFilterExpression?: Record<string, unknown>;
};

export type PartialIndexCollection = {
  indexes(): Promise<PartialIndex[]>;
  createIndex(
    key: Record<string, number>,
    options: { name: string; partialFilterExpression: Record<string, unknown> }
  ): Promise<string>;
  dropIndex(name: string): Promise<unknown>;
};

export type PartialIndexDb = {
  collection(name: string): PartialIndexCollection;
};

export declare const up: (db: PartialIndexDb | Db) => Promise<void>;
export declare const down: (db: PartialIndexDb | Db) => Promise<void>;
