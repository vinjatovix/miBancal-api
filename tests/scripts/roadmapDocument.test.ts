import {
  compareIterationIds,
  parsePhaseCell,
  readEntries,
  readNextUp,
  readPhaseTable
} from '../../scripts/roadmapDocument.js';

const documentOf = (...lines: string[]): string => lines.join('\n');

describe('roadmap entries', () => {
  it('reads iterations and tooling entries with their status lines', () => {
    const entries = readEntries(
      documentOf(
        '# Phase 0: Core',
        '## Iteration 19b: Add reads',
        '- **Status**: ✅ Delivered',
        '## Tooling: Lint the scripts',
        '',
        '- **Status**: ⬜ Pending (proposal)'
      )
    );

    expect(entries).toEqual([
      {
        kind: 'iteration',
        id: '19b',
        title: 'Iteration 19b: Add reads',
        anchor: 'iteration-19b-add-reads',
        line: 2,
        statuses: [{ line: 3, text: '✅ Delivered' }]
      },
      {
        kind: 'tooling',
        title: 'Tooling: Lint the scripts',
        anchor: 'tooling-lint-the-scripts',
        line: 4,
        statuses: [{ line: 6, text: '⬜ Pending (proposal)' }]
      }
    ]);
  });

  it('reads an id that a note follows', () => {
    const [entry] = readEntries('## Iteration 84r (Proposal): Treat plants');

    expect(entry?.id).toBe('84r');
  });

  it.each([
    '## Iteration B4: Treat plants',
    '## Iteration 4B: Treat plants',
    '## iteration 4: Treat plants'
  ])('keeps "%s", whose id cannot be read, without an id', (heading) => {
    const [entry] = readEntries(heading);

    expect(entry).toMatchObject({ kind: 'iteration', line: 1 });
    expect(entry).not.toHaveProperty('id');
  });

  it.each(['# Iteration 1: One', '### Iteration 1: One'])(
    'reads no entry from "%s", a heading of another level',
    (heading) => {
      expect(readEntries(heading)).toEqual([]);
    }
  );

  it('gives an entry every status line of its section', () => {
    const [entry] = readEntries(
      documentOf(
        '## Iteration 1: One',
        '- **Status**: ✅ Delivered',
        '### Detail',
        '- **Status**: ⬜ Pending'
      )
    );

    expect(entry?.statuses.map(({ line }) => line)).toEqual([2, 4]);
  });

  it.each(['# Phase 1: Next', '## Notes'])(
    'ends the section of an entry at the heading "%s"',
    (heading) => {
      const [entry] = readEntries(
        documentOf('## Iteration 1: One', heading, '- **Status**: ✅ Delivered')
      );

      expect(entry?.statuses).toEqual([]);
    }
  );

  it('ignores a status line nested in another item', () => {
    const [entry] = readEntries(
      documentOf('## Iteration 1: One', '- Detail', '  - **Status**: x')
    );

    expect(entry?.statuses).toEqual([]);
  });

  it('ignores a status line inside a code fence', () => {
    const [entry] = readEntries(
      documentOf('## Iteration 1: One', '```', '- **Status**: x', '```')
    );

    expect(entry?.statuses).toEqual([]);
  });
});

describe('order of iteration ids', () => {
  it('goes by number, then by length of the suffix, then by suffix', () => {
    const ids = ['85', '84ac', '84aa', '84z', '9', '84b', '84'];

    expect(ids.toSorted(compareIterationIds)).toEqual([
      '9',
      '84',
      '84b',
      '84z',
      '84aa',
      '84ac',
      '85'
    ]);
  });

  it('leaves 90b after 90', () => {
    expect(compareIterationIds('90b', '90')).toBeGreaterThan(0);
  });
});

describe('iterations cell of a phase', () => {
  it('reads groups of ids and ranges with their marks', () => {
    expect(parsePhaseCell('79–82b, 84 ✅ · 82c ⬜')).toEqual([
      {
        ranges: [
          { from: '79', to: '82b' },
          { from: '84', to: '84' }
        ],
        mark: '✅'
      },
      { ranges: [{ from: '82c', to: '82c' }], mark: '⬜' }
    ]);
  });

  it('ignores the ids, marks, links and nested parentheses of a note', () => {
    const groups = parsePhaseCell(
      '45 ✅ (stack, [ADR 6](adr/6.md) · 46 ⬜ (old)) · 47 🟡 (left)'
    );

    expect(groups?.map(({ mark }) => mark)).toEqual(['✅', '🟡']);
  });

  it.each([
    ['an empty cell', ''],
    ['bold text', '**45 ✅**'],
    ['an exception', '83–86 ⬜, except 84 ✅'],
    ['a group without a mark', '1–19b'],
    ['text outside a note', '58a ✅ delivered'],
    ['a note before the mark', '58a (shape) ✅'],
    ['an unclosed note', '58a ✅ (shape'],
    ['a parenthesis that nothing opens', '58a ✅ shape)'],
    ['a text between inverted parentheses', '58a ✅)shape('],
    ['two notes in a group', '58a ✅ (shape) (size)'],
    ['a hyphen in place of a dash', '1-3 ✅'],
    ['a range that goes backwards', '9–3 ✅']
  ])('does not read %s', (_case, cell) => {
    expect(parsePhaseCell(cell)).toBeUndefined();
  });
});

describe('table of phases', () => {
  const HEADER = [
    '| Phase | Iterations | Status |',
    '| ----- | ---------- | ------ |'
  ];

  it('reads each row with its padding removed', () => {
    const rows = readPhaseTable(
      documentOf(...HEADER, '| 0 — Core   | 1–2 ✅     | ✅     |', '', '| x |')
    );

    expect(rows).toEqual([
      {
        line: 3,
        groups: [{ ranges: [{ from: '1', to: '2' }], mark: '✅' }],
        mark: '✅'
      }
    ]);
  });

  it('keeps a row that cannot be read, without its groups or mark', () => {
    const rows = readPhaseTable(
      documentOf(...HEADER, '| 0 | soon | ✅ Done |')
    );

    expect(rows).toEqual([{ line: 3 }]);
  });

  it('finds no table when no header has the three columns', () => {
    expect(readPhaseTable('| Phase | Status |')).toBeUndefined();
  });
});

describe('next up block', () => {
  it('holds the list and the paragraphs until the next rule', () => {
    const block = readNextUp(
      documentOf(
        'The list **Next up** comes after [zero](#zero)',
        '**Next up (agreed).** Take the first:',
        '',
        '1. [One](#one)',
        '   and [more](#more)',
        '2. Two',
        '',
        'Afterwards, [three](#three).',
        '',
        '---',
        '[four](#four)'
      )
    );

    expect(block?.line).toBe(2);
    expect(block?.links.map(({ target }) => target)).toEqual([
      '#one',
      '#more',
      '#three'
    ]);
    expect(
      block?.items.map(({ line, links }) => [
        line,
        links.map(({ target }) => target)
      ])
    ).toEqual([
      [4, ['#one', '#more']],
      [6, []]
    ]);
  });

  it('is not found without its opening line', () => {
    expect(readNextUp('1. [One](#one)')).toBeUndefined();
  });
});
