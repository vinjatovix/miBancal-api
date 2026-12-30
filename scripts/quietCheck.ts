import { spawnSync } from 'node:child_process';
import { closeSync, mkdirSync, openSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { failureExcerptOf, highlightsOf } from './quietCheckReport.js';

const LOG_DIRECTORY = join('node_modules', '.cache', 'quiet-check');
const MS_PER_SECOND = 1000;
const DEFAULT_STEPS: readonly string[] = [
  'format:check',
  'lint',
  'typecheck',
  'build',
  'check-circular',
  'test'
];

function print(lines: readonly string[]): void {
  process.stdout.write(`${lines.join('\n')}\n`);
}

function logPathOf(step: string): string {
  return join(LOG_DIRECTORY, `${step.replaceAll(/[^\w.-]+/g, '_')}.log`);
}

function run(npmPath: string, step: string, logPath: string): boolean {
  const log = openSync(logPath, 'w');
  try {
    const { status } = spawnSync(
      process.execPath,
      [npmPath, 'run', ...step.trim().split(/\s+/)],
      { stdio: ['ignore', log, log] }
    );
    return status === 0;
  } finally {
    closeSync(log);
  }
}

function passes(npmPath: string, step: string): boolean {
  const logPath = logPathOf(step);
  const startedAt = Date.now();
  const hasPassed = run(npmPath, step, logPath);
  const seconds = Math.round((Date.now() - startedAt) / MS_PER_SECOND);
  const output = readFileSync(logPath, 'utf8');
  print(
    hasPassed
      ? [`PASS ${step} (${seconds} s)`, ...highlightsOf(output)]
      : [`FAIL ${step} (${seconds} s) ${logPath}`, ...failureExcerptOf(output)]
  );
  return hasPassed;
}

function main(): void {
  const npmPath = process.env.npm_execpath;
  if (!npmPath) {
    print(['Run it with "npm run check:quiet"']);
    process.exitCode = 1;
    return;
  }
  mkdirSync(LOG_DIRECTORY, { recursive: true });
  const requested = process.argv.slice(2);
  const steps = requested.length > 0 ? requested : DEFAULT_STEPS;
  const failed = steps.filter((step) => !passes(npmPath, step));
  if (failed.length > 0) process.exitCode = 1;
}

main();
