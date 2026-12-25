import type { AccountChanger } from '../../../Contexts/Auth/application/services/changeAccounts.js';
import type { MongoUriTarget } from '../../shared/index.js';
import { assertCanConfirm, confirmTarget } from '../confirmTarget.js';
import type { Terminal } from '../terminal.js';

export type ChangeAccountsDependencies = {
  target: MongoUriTarget;
  terminal: Terminal;
};

/** The exit code says if every account ended as asked. */
export const changeAccounts = async (
  { target, terminal }: ChangeAccountsDependencies,
  changer: AccountChanger,
  { userIds, effect }: { userIds: readonly string[]; effect: string }
): Promise<number> => {
  assertCanConfirm(terminal);
  const found = await changer.countFound(userIds);
  terminal.print(`Accounts found: ${found} of ${userIds.length}`);
  terminal.print(effect);
  await confirmTarget(target, terminal);

  const changes = await changer.execute(userIds);
  for (const { userId, result } of changes) {
    terminal.print(`${userId}: ${result}`);
  }

  return changes.some(
    ({ result }) => result === 'notFound' || result === 'conflict'
  )
    ? 1
    : 0;
};
