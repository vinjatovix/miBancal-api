import { createError } from '../../shared/errors/index.js';
import type { MongoUriTarget } from '../shared/index.js';
import type { Terminal } from './terminal.js';

export const describeTarget = ({ host, database }: MongoUriTarget): string =>
  `${host}/${database}`;

export const assertCanConfirm = ({ isInteractive }: Terminal): void => {
  if (!isInteractive) {
    throw createError.internal(
      'This command needs a terminal, to confirm the target. Nothing was written'
    );
  }
};

/**
 * The damaged database and the new one can be alive with the same name, so the
 * owner types the server too.
 */
export const confirmTarget = async (
  target: MongoUriTarget,
  terminal: Terminal
): Promise<void> => {
  assertCanConfirm(terminal);
  const expected = describeTarget(target);
  terminal.print(`This command writes to ${expected}`);
  const answer = await terminal.ask(
    'Compare it with the panel of Atlas, then type that exact text to continue: '
  );
  if (answer?.trim() !== expected) {
    throw createError.internal(
      'The text typed is not the target. Nothing was written'
    );
  }
};
