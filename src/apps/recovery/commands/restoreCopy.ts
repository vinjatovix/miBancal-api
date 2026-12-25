import type { MongoClient } from 'mongodb';

import type { LoadDatabaseCopy } from '../../../Contexts/Backups/application/services/LoadDatabaseCopy.js';
import type { MongoUriTarget } from '../../shared/index.js';
import { describeTarget } from '../confirmTarget.js';
import type { Terminal } from '../terminal.js';
import { copyLines, loadedLines } from './copyLines.js';

const DELETE_COMMAND = 'npm run backup:delete-restored';

export type RestoreCopyDependencies = {
  loadDatabaseCopy: Pick<LoadDatabaseCopy, 'execute'>;
  DBClient: MongoClient;
  target: MongoUriTarget;
  terminal: Terminal;
};

const offerToDelete = async (
  drop: () => Promise<unknown>,
  { database }: MongoUriTarget,
  terminal: Terminal
): Promise<void> => {
  const answer = terminal.isInteractive
    ? await terminal.ask(
        `It holds personal data. When you finish, type "yes" to delete ${database}: `
      )
    : undefined;
  if (answer?.trim().toLowerCase() === 'yes') {
    await drop();
    terminal.print(`${database} is deleted`);
    return;
  }
  terminal.print(
    `${database} stays, with personal data. Delete it with: ${DELETE_COMMAND}`
  );
};

export const restoreCopy = async (
  { loadDatabaseCopy, DBClient, target, terminal }: RestoreCopyDependencies,
  copyName: string | undefined
): Promise<number> => {
  const drop = (): Promise<unknown> =>
    DBClient.db(target.database).dropDatabase();

  const { manifest, loaded } = await loadDatabaseCopy.execute({
    copyName,
    beforeWrite: async (copy) => {
      copyLines(copy).forEach(terminal.print);
      await drop();
    }
  });
  loadedLines(manifest, loaded).forEach(terminal.print);
  terminal.print(`The copy is restored in ${describeTarget(target)}`);
  await offerToDelete(drop, target, terminal);

  return 0;
};
