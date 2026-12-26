import { existsSync, readFileSync } from 'node:fs';
import { text } from 'node:stream/consumers';

import { globSync } from 'glob';

import {
  checkFileNames,
  checkGherkinTitles,
  checkPackageScripts,
  type ConventionFinding,
  formatFinding
} from './conventionChecks.js';
import { checkRoadmap, ROADMAP_PATH } from './roadmapChecks.js';

type ConventionCheck = () => ConventionFinding[];

type PackageManifest = { scripts?: Record<string, string> };

const readText = (path: string): string => readFileSync(path, 'utf8');

const sourceAndTestFiles = (): string[] =>
  globSync('{src,tests}/**/*', { nodir: true, posix: true });

const featureFiles = (): string[] =>
  globSync('tests/**/*.feature', { nodir: true, posix: true });

const packageScripts = (): Record<string, string> => {
  const manifest = JSON.parse(readText('package.json')) as PackageManifest;
  return manifest.scripts ?? {};
};

const trackedPathsFromStandardInput = async (): Promise<Set<string>> => {
  const list = process.stdin.isTTY ? '' : await text(process.stdin);
  return new Set(list.split('\n').filter((path) => existsSync(path)));
};

const trackedPaths = await trackedPathsFromStandardInput();

const checks: readonly ConventionCheck[] = [
  () => checkFileNames(sourceAndTestFiles()),
  () =>
    featureFiles().flatMap((file) => checkGherkinTitles(file, readText(file))),
  () => checkPackageScripts(packageScripts()),
  () =>
    checkRoadmap(readText(ROADMAP_PATH), {
      trackedPaths,
      readFile: readText
    })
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
