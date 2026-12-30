import {
  failureExcerptOf,
  highlightsOf
} from '../../scripts/quietCheckReport.js';

const manyLines = (count: number): string =>
  Array.from({ length: count }, (_, index) => `error ${index + 1}`).join('\n');

describe('highlightsOf', () => {
  it.each([
    ['Jest', 'Tests:       12 passed, 12 total'],
    ['Vitest', '      Tests  12 passed (12)'],
    ['Cucumber', '3 scenarios (3 passed)'],
    ['unexpected stderr', 'stderr | tests/a.test.ts > warns']
  ])('keeps the summary line of %s', (_tool, line) => {
    expect(highlightsOf(`PASS a.test.ts\n${line}\nDone`)).toEqual([
      line.trim()
    ]);
  });

  it('reads coloured output', () => {
    expect(highlightsOf('\u001B[1mTests:\u001B[22m 1 passed')).toEqual([
      'Tests: 1 passed'
    ]);
  });
});

describe('failureExcerptOf', () => {
  it('keeps the file and its errors and drops what passed', () => {
    const output = [
      '> eslint .',
      'PASS a.test.ts',
      '  ✓ adds (2 ms)',
      'a.ts    | 100 | 100 | 100 |',
      '/src/b.ts',
      '  3:1  error  Unexpected any'
    ].join('\n');

    expect(failureExcerptOf(output)).toEqual([
      '/src/b.ts',
      '  3:1  error  Unexpected any'
    ]);
  });

  it('says so when a failed script printed nothing', () => {
    expect(failureExcerptOf('')).toHaveLength(1);
  });

  it('shows every line when they fit', () => {
    expect(failureExcerptOf(manyLines(50))).toHaveLength(50);
  });

  it('shows the start and the end of a long failure', () => {
    const excerpt = failureExcerptOf(manyLines(200));

    expect(excerpt).toHaveLength(51);
    expect(excerpt[0]).toBe('error 1');
    expect(excerpt[40]).toContain('150');
    expect(excerpt.at(-1)).toBe('error 200');
  });
});
