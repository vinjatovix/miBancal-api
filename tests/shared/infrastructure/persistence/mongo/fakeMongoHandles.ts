import type { Db, MongoClient } from 'mongodb';

export function fakeDb(): Db {
  return { collection: vi.fn() } as unknown as Db;
}

export function fakeMongoClient(): MongoClient {
  return {
    db: vi.fn(fakeDb),
    startSession: vi.fn(),
    close: vi.fn()
  } as unknown as MongoClient;
}
