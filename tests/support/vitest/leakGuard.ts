import { relative } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

import { afterAll, expect, inject } from 'vitest';

import { LEAK_GRACE_PERIOD_MS, LEAKS_COMMAND } from './leakGracePeriod.js';

type ResourceCounts = Map<string, number>;

const RECHECK_INTERVAL_MS = 100;
const HOOK_MARGIN_MS = 5_000;

const countByType = (): ResourceCounts => {
  const counts: ResourceCounts = new Map();

  for (const type of process.getActiveResourcesInfo()) {
    counts.set(type, (counts.get(type) ?? 0) + 1);
  }

  return counts;
};

/**
 * A piped stdio stream opens its handle on first access and keeps it, so a
 * file that is the first to use it would read as a leak. Reading the getters
 * opens all of them before the baseline is taken.
 */
const openStdioHandles = (): readonly unknown[] => [
  process.stdin,
  process.stdout,
  process.stderr
];

const excessResources = (baseline: ResourceCounts): ResourceCounts => {
  const excess: ResourceCounts = new Map();

  for (const [type, count] of countByType()) {
    const extra = count - (baseline.get(type) ?? 0);
    if (extra > 0) excess.set(type, extra);
  }

  return excess;
};

const waitForRelease = async (
  baseline: ResourceCounts
): Promise<ResourceCounts> => {
  const deadline = Date.now() + LEAK_GRACE_PERIOD_MS;
  let excess = excessResources(baseline);

  while (excess.size > 0 && Date.now() < deadline) {
    await sleep(RECHECK_INTERVAL_MS); // NOSONAR: polling, each check must wait for the previous one
    excess = excessResources(baseline);
  }

  return excess;
};

const formatLeakMessage = (
  testFile: string,
  excess: ResourceCounts
): string => {
  const resources = [...excess]
    .map(([type, extra]) => `${type} (+${extra})`)
    .join(', ');

  return (
    `${testFile} left resources open ${LEAK_GRACE_PERIOD_MS / 1000} s after ` +
    `its last hook: ${resources}. Run \`${LEAKS_COMMAND}\` to see where they ` +
    'were opened.'
  );
};

/**
 * Setup file that fails a test file when it ends with more active resources
 * (timers, sockets, servers…) than it started with. It compares counts per
 * type, so a file that closes one socket and leaves another open goes
 * unnoticed. It must be the first setup file: `afterAll` hooks run in reverse
 * order, so this check runs after every hook of the file. Off in watch mode.
 */
if (!inject('isWatchMode')) {
  openStdioHandles();
  const baseline = countByType();

  afterAll(async () => {
    const excess = await waitForRelease(baseline);

    if (excess.size > 0) {
      const testFile = relative(
        process.cwd(),
        expect.getState().testPath ?? 'This file'
      );
      throw new TypeError(formatLeakMessage(testFile, excess));
    }
  }, LEAK_GRACE_PERIOD_MS + HOOK_MARGIN_MS);
}
