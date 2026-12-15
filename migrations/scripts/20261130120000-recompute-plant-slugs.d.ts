import type { Db } from 'mongodb';

export type MigrationDocument = {
  _id: unknown;
  slug?: string;
  identity?: { scientificName?: string };
};

export type MigrationFindCursor = {
  toArray(): Promise<MigrationDocument[]>;
};

export type MigrationUpdateOperation = {
  updateOne: {
    filter: Record<string, unknown>;
    update: Record<string, unknown>;
  };
};

export type MigrationCollection = {
  find(
    filter: Record<string, unknown>,
    options?: Record<string, unknown>
  ): MigrationFindCursor;
  bulkWrite(
    operations: MigrationUpdateOperation[],
    options?: Record<string, unknown>
  ): Promise<{ matchedCount?: number }>;
};

export type MigrationDb = {
  collection(name: string): MigrationCollection;
};

export type SlugRecomputeCache = {
  del(key: string): Promise<unknown>;
  incr(key: string): Promise<number>;
  close(): Promise<void>;
};

export type SlugRecomputeLog = {
  info(message: string): void;
  warn(message: string, error?: unknown): void;
};

export type SlugRecomputeSummary = {
  recomputed: number;
  unchanged: number;
  withoutScientificName: string[];
  notMatched: string[];
  cacheCleared: boolean;
};

export type RedisClientLike = {
  connect(): Promise<unknown>;
  del(key: string): Promise<number>;
  incr(key: string): Promise<number>;
  quit(): Promise<unknown>;
  disconnect(): void;
  on(event: 'error', listener: (error: Error) => void): unknown;
};

export declare const slugify: (text: string) => string;

export declare const plantCacheKeys: {
  id(uuid: string): string;
  slug(slug: string): string;
  readonly generation: string;
};

export declare const recomputePlantSlugs: (
  db: MigrationDb | Db,
  collaborators: {
    cache: SlugRecomputeCache | undefined;
    log: SlugRecomputeLog;
  }
) => Promise<SlugRecomputeSummary>;

export declare const openPlantCache: (
  env: Record<string, string | undefined>,
  log: SlugRecomputeLog,
  createClient?: (url: string) => RedisClientLike
) => Promise<SlugRecomputeCache | undefined>;

export declare const up: (db: MigrationDb | Db) => Promise<void>;
export declare const down: (db?: MigrationDb | Db) => Promise<void>;
