import { readFileSync } from 'node:fs';

import { globSync } from 'glob';

import {
  checkFileNames,
  checkGherkinTitles,
  checkPackageScripts,
  type ConventionFinding,
  formatFinding
} from './conventionChecks.js';

type ConventionCheck = () => ConventionFinding[];

type PackageManifest = { scripts?: Record<string, string> };

const sourceAndTestFiles = (): string[] =>
  globSync('{src,tests}/**/*', { nodir: true, posix: true });

const featureFiles = (): string[] =>
  globSync('tests/**/*.feature', { nodir: true, posix: true });

const packageScripts = (): Record<string, string> => {
  const manifest = JSON.parse(
    readFileSync('package.json', 'utf8')
  ) as PackageManifest;
  return manifest.scripts ?? {};
};

const checks: readonly ConventionCheck[] = [
  () => checkFileNames(sourceAndTestFiles()),
  () =>
    featureFiles().flatMap((file) =>
      checkGherkinTitles(file, readFileSync(file, 'utf8'))
    ),
  () => checkPackageScripts(packageScripts())
];

const findings = checks.flatMap((check) => check());

for (const finding of findings) {
  console.error(formatFinding(finding));
}

if (findings.length > 0) {
  console.error(`[validate-conventions] ${findings.length} finding(s)`);
  process.exitCode = 1;
} else {
  console.log('[validate-conventions] OK (no findings)');
}
