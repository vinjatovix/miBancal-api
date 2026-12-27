import {
  checkLinks,
  checkNextUp,
  checkPhases,
  checkRoadmap,
  checkStatuses,
  checkTrackedFiles
} from '../../scripts/roadmapChecks.js';

const documentOf = (...lines: string[]): string => lines.join('\n');

const iteration = (id: string, status: string): string[] => [
  `## Iteration ${id}: Work`,
  `- **Status**: ${status}`
];

const phaseTable = (...rows: string[]): string[] => [
  '| Phase | Iterations | Status |',
  '| ----- | ---------- | ------ |',
  ...rows,
  ''
];

const DELIVERED = '✅ Delivered';
const PARTIAL = '🟡 Partial';
const PENDING = '⬜ Pending';

describe('roadmap statuses', () => {
  it.each([
    DELIVERED,
    `${DELIVERED} (2026-12-23, branch \`x\`).`,
    `${PARTIAL}. One check is left.`,
    `${PENDING} (proposal)`
  ])('accepts the status "%s"', (status) => {
    expect(checkStatuses(documentOf(...iteration('1', status)))).toEqual([]);
  });

  it.each([
    'Delivered',
    '✅ Done',
    '✅ Pending',
    '🟡 In production',
    '⬜ Pendingish',
    ''
  ])('refuses the status "%s" at its line', (status) => {
    const findings = checkStatuses(documentOf(...iteration('19b', status)));

    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({
      path: 'docs/roadmap.md',
      line: 2,
      convention: 'Roadmap status'
    });
    expect(findings[0]?.instruction).toContain('Iteration 19b: Work');
    for (const form of [DELIVERED, PARTIAL, PENDING]) {
      expect(findings[0]?.instruction).toContain(form);
    }
  });

  it('refuses a tooling entry without a status at its heading', () => {
    const findings = checkStatuses('## Tooling: Lint');

    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({
      line: 1,
      convention: 'Roadmap status'
    });
    expect(findings[0]?.instruction).toContain('Tooling: Lint');
    for (const form of [DELIVERED, PARTIAL, PENDING]) {
      expect(findings[0]?.instruction).toContain(form);
    }
  });

  it('refuses a second status at its line', () => {
    const findings = checkStatuses(
      documentOf(...iteration('1', DELIVERED), `- **Status**: ${DELIVERED}`)
    );

    expect(findings).toHaveLength(1);
    expect(findings[0]?.line).toBe(3);
    expect(findings[0]?.instruction).toContain('Iteration 1: Work');
  });

  it('refuses a repeated iteration id at the second heading', () => {
    const findings = checkStatuses(
      documentOf(...iteration('7', DELIVERED), ...iteration('7', PENDING))
    );

    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ line: 3, convention: 'Roadmap entry' });
    expect(findings[0]?.instruction).toContain('Iteration 7: Work');
  });

  it('refuses an iteration id that cannot be read', () => {
    const findings = checkStatuses(documentOf(...iteration('B4', DELIVERED)));

    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ line: 1, convention: 'Roadmap entry' });
    expect(findings[0]?.instruction).toContain('Iteration B4: Work');
  });
});

describe('roadmap phases', () => {
  const sections = [
    ...iteration('1', DELIVERED),
    ...iteration('2', DELIVERED),
    ...iteration('2b', PENDING),
    '## Tooling: Lint',
    `- **Status**: ${PENDING}`
  ];

  const phasesOf = (...rows: string[]): ReturnType<typeof checkPhases> =>
    checkPhases(documentOf(...phaseTable(...rows), ...sections));

  it('accepts a table that holds each iteration once with its mark', () => {
    expect(phasesOf('| 0 | 1–2 ✅ · 2b ⬜ (later) | 🟡 |')).toEqual([]);
  });

  it.each([
    ['an iteration that no row holds', '| 0 | 1–2 ✅ | ✅ |', 9, ['2b']],
    [
      'an iteration that appears twice',
      '| 0 | 1–2, 2 ✅ · 2b ⬜ | 🟡 |',
      3,
      ['2']
    ],
    [
      'an iteration without a section',
      '| 0 | 1–2 ✅ · 2b, 9 ⬜ | 🟡 |',
      3,
      ['9']
    ],
    [
      'the start of a range without a section',
      '| 0 | 1–2 ✅ · 2a–2b ⬜ | 🟡 |',
      3,
      ['2a']
    ],
    [
      'the end of a range without a section',
      '| 0 | 1–2 ✅ · 2b–9 ⬜ | 🟡 |',
      3,
      ['9']
    ],
    [
      'a mark that is not the one of the status',
      '| 0 | 1–2 ✅ · 2b 🟡 | 🟡 |',
      3,
      ['2b', '🟡', '⬜']
    ],
    [
      'a row mark that is not the one of its iterations',
      '| 0 | 1–2 ✅ · 2b ⬜ | ✅ |',
      3,
      ['✅', '🟡']
    ]
  ])('refuses %s', (_case, row, line, names) => {
    const findings = phasesOf(row);

    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({
      path: 'docs/roadmap.md',
      line,
      convention: 'Roadmap phases'
    });
    for (const name of names) {
      expect(findings[0]?.instruction).toContain(name);
    }
  });

  it.each([
    ['iterations cell', '| 0 | 1–2 ✅ delivered | ✅ |'],
    ['row mark', '| 0 | 1–2 ✅ · 2b ⬜ | 🟡 Partial |']
  ])('refuses a row whose %s cannot be read', (_case, row) => {
    expect(phasesOf(row)[0]).toMatchObject({
      line: 3,
      convention: 'Roadmap phases'
    });
  });

  it.each([
    ['✅', '1–2 ✅'],
    ['⬜', '2b ⬜']
  ])('asks for the row mark %s when every iteration has it', (mark, cell) => {
    const rest = cell.startsWith('1')
      ? '| 1 | 2b ⬜ | ⬜ |'
      : '| 1 | 1–2 ✅ | ✅ |';

    expect(phasesOf(`| 0 | ${cell} | ${mark} |`, rest)).toEqual([]);
    expect(phasesOf(`| 0 | ${cell} | 🟡 |`, rest)).toHaveLength(1);
  });

  it('accepts a partial iteration with the partial mark', () => {
    const content = documentOf(
      ...phaseTable('| 0 | 1 🟡 (one check left) | 🟡 |'),
      ...iteration('1', PARTIAL)
    );

    expect(checkPhases(content)).toEqual([]);
  });

  it('compares no mark with an iteration that has two statuses', () => {
    const content = documentOf(
      ...phaseTable('| 0 | 1 ✅ | ✅ |'),
      ...iteration('1', PENDING),
      `- **Status**: ${DELIVERED}`
    );

    expect(checkPhases(content)).toEqual([]);
  });

  it('refuses a roadmap without the table', () => {
    const findings = checkPhases(documentOf(...sections));

    expect(findings).toHaveLength(1);
    expect(findings[0]?.convention).toBe('Roadmap phases');
  });
});

describe('roadmap next up', () => {
  const nextUpOf = (...lines: string[]): ReturnType<typeof checkNextUp> =>
    checkNextUp(
      documentOf(
        '**Next up.** Take the first:',
        '',
        ...lines,
        '',
        '---',
        ...iteration('1', DELIVERED),
        ...iteration('2', PARTIAL),
        ...iteration('3', `${PENDING} (proposal)`)
      )
    );

  it('accepts partial and pending entries, and delivered ones as context', () => {
    expect(
      nextUpOf(
        '1. [Two](#iteration-2-work) (it follows [one](#iteration-1-work)).',
        '',
        'Afterwards, [three](#iteration-3-work).'
      )
    ).toEqual([]);
  });

  it('refuses a delivered entry in the list', () => {
    const findings = nextUpOf('1. [One](#iteration-1-work)');

    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({
      path: 'docs/roadmap.md',
      line: 3,
      convention: 'Roadmap next up'
    });
    expect(findings[0]?.instruction).toContain('Iteration 1: Work');
  });

  it('refuses a delivered entry in a paragraph after the list', () => {
    const findings = nextUpOf(
      '1. [Two](#iteration-2-work)',
      '',
      'Then [one](#iteration-1-work).'
    );

    expect(findings).toHaveLength(1);
    expect(findings[0]?.line).toBe(5);
  });

  it.each([
    'Something without a link',
    'Only context ([two](#iteration-2-work))',
    '[A page](spec/page.md)'
  ])('refuses the item "%s", which names no entry', (text) => {
    const findings = nextUpOf('1. [Two](#iteration-2-work)', `2. ${text}`);

    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({
      line: 4,
      convention: 'Roadmap next up'
    });
  });

  it.each([
    ['block', documentOf(...iteration('1', DELIVERED))],
    ['numbered list', documentOf('**Next up.** Nothing.', '', '---')]
  ])('refuses a roadmap without the %s', (_case, content) => {
    const findings = checkNextUp(content);

    expect(findings).toHaveLength(1);
    expect(findings[0]?.convention).toBe('Roadmap next up');
  });
});

describe('roadmap links', () => {
  const files: Record<string, string> = {
    'docs/spec/auth.md': '## 1. Sign in',
    'docs/adr/0006-logs.md': '',
    'src/index.ts': '',
    'README.md': '# Agro'
  };
  const sources = {
    trackedPaths: new Set(Object.keys(files)),
    readFile: (path: string): string => files[path] ?? ''
  };
  const linksOf = (target: string): ReturnType<typeof checkLinks> =>
    checkLinks(documentOf('## Here', `[text](${target})`), sources);

  it.each([
    '#here',
    'spec/auth.md',
    'spec/auth.md#1-sign-in',
    'spec/',
    'adr',
    '../README.md#agro',
    '../src/index.ts#L10'
  ])('accepts the link "%s"', (target) => {
    expect(linksOf(target)).toEqual([]);
  });

  it.each([
    '#there',
    'spec/auth.md#2-sign-out',
    'spec/missing.md',
    'spec/aut',
    '../specs/001-login/spec.md'
  ])('refuses the link "%s"', (target) => {
    const findings = linksOf(target);

    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({
      path: 'docs/roadmap.md',
      line: 2,
      convention: 'Roadmap links'
    });
    expect(findings[0]?.instruction).toContain(target);
  });

  it('says that git must track the file of a refused link', () => {
    expect(linksOf('spec/missing.md')[0]?.instruction).toMatch(/git/);
  });
});

describe('tracked files', () => {
  it('accepts a list with files', () => {
    expect(checkTrackedFiles(new Set(['README.md']))).toEqual([]);
  });

  it('refuses an empty list and says how to run the check', () => {
    const [finding] = checkTrackedFiles(new Set());

    expect(finding?.convention).toBe('Tracked files');
    expect(finding?.instruction).toContain('npm run lint:conventions');
  });
});

describe('the whole roadmap', () => {
  const broken = documentOf(
    ...phaseTable('| 0 | 1 ✅ | 🟡 |'),
    '**Next up.**',
    '1. Something without a link',
    '---',
    '## Iteration 1: Work',
    '[gone](gone.md)'
  );

  it('gathers the findings of every check', () => {
    const conventions = checkRoadmap(broken, {
      trackedPaths: new Set(['README.md']),
      readFile: () => ''
    }).map(({ convention }) => convention);

    expect(conventions).toEqual([
      'Roadmap status',
      'Roadmap phases',
      'Roadmap next up',
      'Roadmap links'
    ]);
  });

  it('checks no link when the list of tracked files is empty', () => {
    const conventions = checkRoadmap(broken, {
      trackedPaths: new Set(),
      readFile: () => ''
    }).map(({ convention }) => convention);

    expect(conventions).toEqual([
      'Tracked files',
      'Roadmap status',
      'Roadmap phases',
      'Roadmap next up'
    ]);
  });
});
