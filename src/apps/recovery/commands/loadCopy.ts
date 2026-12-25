import type { CopyLoader } from '../../../Contexts/Backups/application/index.js';
import type { LoadDatabaseCopy } from '../../../Contexts/Backups/application/services/LoadDatabaseCopy.js';
import type { MongoUriTarget } from '../../shared/index.js';
import {
  assertCanConfirm,
  confirmTarget,
  describeTarget
} from '../confirmTarget.js';
import { lossQueryLines } from '../lossQueries.js';
import type { Terminal } from '../terminal.js';
import { copyLines, loadedLines } from './copyLines.js';

export type LoadCopyDependencies = {
  loadDatabaseCopy: Pick<LoadDatabaseCopy, 'execute'>;
  copyLoader: Pick<CopyLoader, 'assertTargetIsEmpty'>;
  target: MongoUriTarget;
  terminal: Terminal;
  clock: () => Date;
};

export const loadCopy = async (
  {
    loadDatabaseCopy,
    copyLoader,
    target,
    terminal,
    clock
  }: LoadCopyDependencies,
  copyName: string | undefined
): Promise<number> => {
  assertCanConfirm(terminal);
  await copyLoader.assertTargetIsEmpty();

  const { manifest, loaded } = await loadDatabaseCopy.execute({
    copyName,
    beforeWrite: async (copy) => {
      copyLines(copy).forEach(terminal.print);
      await confirmTarget(target, terminal);
    }
  });

  loadedLines(manifest, loaded).forEach(terminal.print);
  terminal.print(`The copy is loaded in ${describeTarget(target)}`);
  terminal.print('');
  lossQueryLines(manifest.createdAt, clock()).forEach(terminal.print);

  return 0;
};
