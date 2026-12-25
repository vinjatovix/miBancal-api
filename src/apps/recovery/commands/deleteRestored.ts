import type { MongoClient } from 'mongodb';

import { isRestoredDatabase } from '../config/recoveryConfig.js';
import type { Terminal } from '../terminal.js';

export type DeleteRestoredDependencies = {
  DBClient: MongoClient;
  terminal: Terminal;
};

export const deleteRestored = async ({
  DBClient,
  terminal
}: DeleteRestoredDependencies): Promise<number> => {
  const { databases } = await DBClient.db()
    .admin()
    .listDatabases({ nameOnly: true });
  const restored = databases.map(({ name }) => name).filter(isRestoredDatabase);

  for (const name of restored) {
    await DBClient.db(name).dropDatabase();
    terminal.print(`${name} is deleted`);
  }
  if (restored.length === 0) terminal.print('There is no restored data');

  return 0;
};
