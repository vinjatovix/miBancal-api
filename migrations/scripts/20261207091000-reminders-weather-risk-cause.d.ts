import type { Db } from 'mongodb';

export type WeatherRiskCauseCollection = {
  updateMany(
    filter: Record<string, unknown>,
    update: Record<string, unknown>[]
  ): Promise<unknown>;
};

export type WeatherRiskCauseDb = {
  collection(name: string): WeatherRiskCauseCollection;
};

export declare const up: (db: WeatherRiskCauseDb | Db) => Promise<void>;
export declare const down: (db: WeatherRiskCauseDb | Db) => Promise<void>;
