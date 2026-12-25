import { UuidValidator } from '../../Contexts/shared/domain/valueObject/UuidValidator.js';
import { createError } from '../../shared/errors/index.js';

const LABEL_OPTION = '--as';

export type RestoreArguments = {
  copyName: string | undefined;
  label: string | undefined;
};

const refuse = (usage: string): never => {
  throw createError.internal(`Usage: ${usage}`);
};

const copyNameFrom = (
  args: readonly string[],
  usage: string
): string | undefined => {
  const [copyName] = args;
  if (args.length > 1 || copyName?.startsWith('-')) return refuse(usage);

  return copyName;
};

export const restoreArguments = (args: readonly string[]): RestoreArguments => {
  const usage = 'npm run backup:restore -- [copy] [--as <label>]';
  const position = args.indexOf(LABEL_OPTION);
  if (position === -1) {
    return { copyName: copyNameFrom(args, usage), label: undefined };
  }
  const label = args[position + 1];
  if (label === undefined) return refuse(usage);

  return {
    copyName: copyNameFrom(args.toSpliced(position, 2), usage),
    label
  };
};

export const loadArguments = (args: readonly string[]): string | undefined =>
  copyNameFrom(args, 'npm run recovery:load -- [copy]');

export const assertNoArguments = (args: readonly string[]): void => {
  if (args.length > 0) refuse('npm run backup:delete-restored');
};

/** Without repeated ids. One that is not valid refuses them all. */
export const accountIds = (args: readonly string[]): string[] => {
  const ids = args.map((id) => id.trim().toLowerCase());
  if (ids.length === 0) {
    throw createError.internal('Give the id of at least one account');
  }
  const invalid = ids.filter((id) => !UuidValidator.isValid(id));
  if (invalid.length > 0) {
    throw createError.internal(
      `These are not ids of accounts, so nothing was written: ${invalid.join(', ')}`
    );
  }

  return [...new Set(ids)];
};
