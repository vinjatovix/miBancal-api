import type { Db, MongoClient } from 'mongodb';

export function fakeDb(): Db {
  return { collection: jest.fn() } as unknown as Db;
}

export function fakeMongoClient(): MongoClient {
  return {
    db: jest.fn(fakeDb),
    startSession: jest.fn(),
    close: jest.fn()
  } as unknown as MongoClient;
}
