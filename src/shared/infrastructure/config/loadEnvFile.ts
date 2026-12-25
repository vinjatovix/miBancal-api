import dotenv from 'dotenv';

const SHELL_FIRST_PREFIXES = ['BACKUP_', 'RECOVERY_'];

/**
 * The file replaces what the shell sets, except for these names: each one
 * chooses which database is copied or written, often only for one command.
 */
const shellFirstVariables = (): NodeJS.ProcessEnv =>
  Object.fromEntries(
    Object.entries(process.env).filter(([name]) =>
      SHELL_FIRST_PREFIXES.some((prefix) => name.startsWith(prefix))
    )
  );

export const loadEnvFile = (): void => {
  const fromShell = shellFirstVariables();

  dotenv.config({
    path: process.env.NODE_ENV === 'test' ? '.env.test' : '.env',
    override: true,
    quiet: true
  });

  Object.assign(process.env, fromShell);
};
