import { stripVTControlCharacters } from 'node:util';

const MAX_LINE_LENGTH = 240;
const MAX_HIGHLIGHTS = 10;
const FIRST_FAILURE_LINES = 40;
const LAST_FAILURE_LINES = 10;

const HIGHLIGHT =
  /^(?:Tests|Test Suites|Test Files):?\s|^\d+ scenarios?\b|^stderr \|/;
const NOISE = /^(?:>|PASS\b|✓|✔)|^[^|]+\|[^|]+\|[^|]+\|/;

function readableLines(output: string): string[] {
  return stripVTControlCharacters(output)
    .split(/\r?\n|\r/)
    .map((line) => line.trimEnd().slice(0, MAX_LINE_LENGTH))
    .filter((line) => line.trim() !== '');
}

export function highlightsOf(output: string): string[] {
  return readableLines(output)
    .map((line) => line.trim())
    .filter((line) => HIGHLIGHT.test(line))
    .slice(0, MAX_HIGHLIGHTS);
}

export function failureExcerptOf(output: string): string[] {
  const lines = readableLines(output).filter(
    (line) => !NOISE.test(line.trim())
  );
  const hiddenCount = lines.length - FIRST_FAILURE_LINES - LAST_FAILURE_LINES;
  if (lines.length === 0) return ['It printed nothing. Does the script exist?'];
  if (hiddenCount <= 0) return lines;
  return [
    ...lines.slice(0, FIRST_FAILURE_LINES),
    `… ${hiddenCount} more lines in the log …`,
    ...lines.slice(-LAST_FAILURE_LINES)
  ];
}
