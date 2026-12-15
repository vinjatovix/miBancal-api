import type { Db } from 'mongodb';

export type ReminderIndex = {
  name: string;
  key: Record<string, number>;
  partialFilterExpression?: Record<string, unknown>;
};

export type ReminderIndexCollection = {
  indexes(): Promise<ReminderIndex[]>;
  createIndex(
    key: Record<string, number>,
    options: { name: string }
  ): Promise<string>;
  dropIndex(name: string): Promise<unknown>;
};

export type ReminderIndexDb = {
  collection(name: string): ReminderIndexCollection;
};

export declare const up: (db: ReminderIndexDb | Db) => Promise<void>;
export declare const down: (db: ReminderIndexDb | Db) => Promise<void>;
