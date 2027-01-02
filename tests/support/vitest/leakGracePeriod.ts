/**
 * How long a finished test file (or the whole run) may keep resources open
 * before the leak guard fails it; not configurable from the environment.
 */
export const LEAK_GRACE_PERIOD_MS = 10_000;

export const LEAKS_COMMAND = 'npm run test:unit:leaks';
