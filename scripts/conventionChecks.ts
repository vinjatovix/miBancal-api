import path from 'node:path';

import conventionPatterns from './conventionPatterns.json';

export interface ConventionFinding {
  path: string;
  line?: number;
  convention: string;
  instruction: string;
}

const SPEC_ID_PATTERN = new RegExp(conventionPatterns.specIdPattern);

const GHERKIN_TITLE =
  /^\s*(?:Feature|Rule|Background|Scenario Outline|Scenario|Examples|Example):/;

const IGNORED_ERRORS = /(?:^|\s)--dangerouslyIgnoreUnhandledErrors\b/;

export function formatFinding(finding: ConventionFinding): string {
  const location =
    finding.line === undefined
      ? finding.path
      : `${finding.path}:${finding.line}`;
  return `${location}  ${finding.convention}: ${finding.instruction}`;
}

export function checkFileNames(paths: readonly string[]): ConventionFinding[] {
  return paths
    .filter((filePath) => path.basename(filePath).includes('_'))
    .map((filePath) => ({
      path: filePath,
      convention: 'File names',
      instruction:
        'File names use camelCase, PascalCase or kebab-case: rename without underscores.'
    }));
}

export function checkGherkinTitles(
  filePath: string,
  content: string
): ConventionFinding[] {
  return content.split('\n').flatMap((text, index) =>
    GHERKIN_TITLE.test(text) && SPEC_ID_PATTERN.test(text)
      ? [
          {
            path: filePath,
            line: index + 1,
            convention: 'Gherkin titles',
            instruction:
              'Gherkin titles describe behaviour in plain language: remove the spec, plan or task id.'
          }
        ]
      : []
  );
}

export function checkPackageScripts(
  scripts: Readonly<Record<string, string>>
): ConventionFinding[] {
  return Object.entries(scripts)
    .filter(([, command]) => IGNORED_ERRORS.test(command))
    .map(([name]) => ({
      path: 'package.json',
      convention: `Script "${name}"`,
      instruction:
        'Never use --dangerouslyIgnoreUnhandledErrors: an error outside a test must fail the run.'
    }));
}
