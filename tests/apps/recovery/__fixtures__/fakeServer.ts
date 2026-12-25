import type { MongoClient } from 'mongodb';

/** A server with databases, each one with data, that can be listed and dropped. */
export const fakeServer = (databases: string[], steps: string[] = []) => {
  const names = new Set(databases);
  const client = {
    connect: jest.fn(() => Promise.resolve()),
    close: jest.fn(() => Promise.resolve()),
    db: jest.fn((name: string = 'test') => ({
      databaseName: name,
      dropDatabase: () => {
        steps.push(`drop ${name}`);
        return Promise.resolve(names.delete(name));
      },
      listCollections: () => ({
        toArray: () =>
          Promise.resolve(names.has(name) ? [{ name: 'users' }] : [])
      }),
      admin: () => ({
        listDatabases: () =>
          Promise.resolve({
            databases: [...names].map((database) => ({ name: database }))
          })
      })
    }))
  };

  return { names, client, asClient: client as unknown as MongoClient };
};
