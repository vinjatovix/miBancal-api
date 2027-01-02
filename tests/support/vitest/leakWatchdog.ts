import type { TestProject } from 'vitest/node';

import { LEAK_GRACE_PERIOD_MS, LEAKS_COMMAND } from './leakGracePeriod.js';

declare module 'vitest' {
  interface ProvidedContext {
    isWatchMode: boolean;
  }
}

const failIfStillAlive = (): void => {
  setTimeout(() => {
    process.stderr.write(
      `\nThe test run finished but something is still open ` +
        `${LEAK_GRACE_PERIOD_MS / 1000} s later. Run \`${LEAKS_COMMAND}\` to find it.\n`
    );
    process.exit(1);
  }, LEAK_GRACE_PERIOD_MS).unref();
};

/**
 * Root `globalSetup`: when something keeps the main process alive after the
 * run, its teardown fails it with a pointer to the diagnostic command instead
 * of hanging. The timer is unref'd, so a clean process exits at once.
 */
export default function leakWatchdog(project: TestProject): () => void {
  const isWatchMode = project.config.watch;
  project.provide('isWatchMode', isWatchMode);

  return () => {
    if (!isWatchMode) failIfStillAlive();
  };
}
