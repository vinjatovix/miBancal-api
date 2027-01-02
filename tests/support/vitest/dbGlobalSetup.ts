import { config } from 'dotenv';
import { MongoClient } from 'mongodb';

// It reads `.env.test` itself because it runs in the main process, before any
// setup file. It only checks that the server answers; the tests connect with
// the full configuration.

const SERVER_SELECTION_TIMEOUT_MS = 2000;

/**
 * `globalSetup` of the `db` project: one ping before any file runs, so a
 * stopped database fails the group once instead of once per file.
 */
export default async function dbGlobalSetup(): Promise<void> {
  config({ path: '.env.test', override: true, quiet: true });
  const client = new MongoClient(`mongodb://${process.env.MONGO_URL ?? ''}`, {
    directConnection: true,
    serverSelectionTimeoutMS: SERVER_SELECTION_TIMEOUT_MS
  });

  try {
    await client.db('admin').command({ ping: 1 });
  } catch {
    throw new TypeError(
      'The test database is not reachable. Start it with `npm run docker:infra`.'
    );
  } finally {
    await client.close();
  }
}
