import type { Db } from 'mongodb';

export type DropFavourableConditionsCollection = {
  updateMany(
    filter: Record<string, unknown>,
    update: Record<string, unknown>[]
  ): Promise<unknown>;
};

export type DropFavourableConditionsDb = {
  collection(name: string): DropFavourableConditionsCollection;
};

export declare const up: (db: DropFavourableConditionsDb | Db) => Promise<void>;
export declare const down: () => Promise<void>;
