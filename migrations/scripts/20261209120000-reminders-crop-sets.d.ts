import type { Db } from 'mongodb';

export type ReminderCropSetsCollection = {
  countDocuments(filter: Record<string, unknown>): Promise<number>;
  updateMany(
    filter: Record<string, unknown>,
    update: Record<string, unknown>[]
  ): Promise<unknown>;
};

export type ReminderCropSetsDb = {
  collection(name: string): ReminderCropSetsCollection;
};

export declare const up: (db: ReminderCropSetsDb | Db) => Promise<void>;
export declare const down: (db: ReminderCropSetsDb | Db) => Promise<void>;
