import { MongoClient } from 'mongodb';

/** Refuses every connection, and gives the clients that tried to open one. */
export function refuseConnections(): MongoClient[] {
  const clients: MongoClient[] = [];
  jest
    .spyOn(MongoClient.prototype, 'connect')
    .mockImplementation(function connect(this: MongoClient) {
      clients.push(this);
      return Promise.reject(new TypeError('refused'));
    });

  return clients;
}
