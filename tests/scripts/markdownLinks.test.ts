import { readHeadings, readLinks } from '../../scripts/markdownLinks.js';

const documentOf = (...lines: string[]): string => lines.join('\n');

const anchorsOf = (...lines: string[]): string[] =>
  readHeadings(documentOf(...lines)).map(({ anchor }) => anchor);

describe('markdown headings', () => {
  it.each([
    ['## Next Steps', 'next-steps'],
    ['## Iteration 85: Delay by `rain` (v2)!', 'iteration-85-delay-by-rain-v2'],
    [
      '### 3.1 [Anomaly outlook](./x.md) (Iterations 84g & 84i)',
      '31-anomaly-outlook-iterations-84g--84i'
    ],
    ['## An _important_ word', 'an-important-word'],
    ['## Keep snake_case and `_id`', 'keep-snake_case-and-_id'],
    ['## A **bold** título', 'a-bold-título'],
    ['## A composed ti\u0301tulo', 'a-composed-ti\u0301tulo'],
    ['##### Deep detail', 'deep-detail'],
    ['## Trailing spaces  ', 'trailing-spaces']
  ])('gives "%s" the anchor "%s"', (heading, anchor) => {
    expect(anchorsOf(heading)).toEqual([anchor]);
  });

  it('numbers the anchors of repeated headings', () => {
    expect(anchorsOf('# Done', '## Done', '## Other', '## Done')).toEqual([
      'done',
      'done-1',
      'other',
      'done-2'
    ]);
  });

  it('gives the level, the text and the line of each heading', () => {
    expect(readHeadings(documentOf('intro', '', '## Phase one'))).toEqual([
      { level: 2, text: 'Phase one', line: 3, anchor: 'phase-one' }
    ]);
  });

  it('ignores the headings inside code fences', () => {
    expect(
      anchorsOf(
        '```sh',
        '# a comment',
        '```',
        '~~~',
        '# other',
        '~~~',
        '# Real'
      )
    ).toEqual(['real']);
  });

  it('keeps a fence open until one of the same kind and length closes it', () => {
    expect(
      anchorsOf('````md', '```', '# inside', '```', '````', '# Outside')
    ).toEqual(['outside']);
  });

  it('keeps a fence of backticks open at a line of tildes', () => {
    expect(anchorsOf('```', '~~~', '# inside', '```', '# Outside')).toEqual([
      'outside'
    ]);
  });

  it('ignores the headings inside the indented fence of a list item', () => {
    expect(
      anchorsOf('- Run:', '  ```sh', '# a comment', '  ```', '# Outside')
    ).toEqual(['outside']);
  });

  it('keeps a fence open at a line that names a language', () => {
    expect(anchorsOf('```', '```js', '# inside', '```', '# Outside')).toEqual([
      'outside'
    ]);
  });

  it('reads on after a code span of three backticks at the start of a line', () => {
    expect(anchorsOf('```code``` in a sentence', '# Outside')).toEqual([
      'outside'
    ]);
  });
});

describe('markdown links', () => {
  it('gives the target and the line of each link', () => {
    const links = readLinks(
      documentOf('See [one](a.md).', '', '- [two](#b) and [three](c/d.md#e)')
    );

    expect(links).toEqual([
      { target: 'a.md', line: 1, isContext: false },
      { target: '#b', line: 3, isContext: false },
      { target: 'c/d.md#e', line: 3, isContext: false }
    ]);
  });

  it.each([
    ['a sentence in parentheses', 'Text (see [one](#a)).', true],
    ['nested parentheses', 'Text (first (second) [one](#a)).', true],
    ['parentheses after a stray closing one', 'a) text (see [one](#a)).', true],
    ['a text after closed parentheses', 'Text (note) [one](#a).', false],
    ['its own parentheses only', '[one](#a)', false],
    ['parentheses in its text', '[one (two)](#a)', false],
    ['a parenthesis of a code span', '`f(` [one](#a)', false],
    ['an escaped parenthesis', String.raw`\( [one](#a)`, false]
  ])('tells the context of a link with %s', (_case, text, isContext) => {
    expect(readLinks(text)).toEqual([{ target: '#a', line: 1, isContext }]);
  });

  it('follows the parentheses of a sentence over a line break', () => {
    const [link] = readLinks(documentOf('Text (which', 'names [one](#a)).'));

    expect(link).toEqual({ target: '#a', line: 2, isContext: true });
  });

  it.each([
    ['paragraph', ['Open (', '', '[one](#a)']],
    ['bulleted item', ['- Open (', '- [one](#a)']],
    ['item with an asterisk', ['* Open (', '* [one](#a)']],
    ['item with a plus sign', ['+ Open (', '+ [one](#a)']],
    ['numbered item', ['1. Open (', '2. [one](#a)']],
    ['item numbered with a parenthesis', ['1) Open ((', '2) [one](#a)']],
    ['heading', ['Open (', '## [one](#a)']],
    ['table row', ['| Open ( |', '| [one](#a) |']]
  ])('forgets an unclosed parenthesis at the next %s', (_case, lines) => {
    expect(readLinks(documentOf(...lines))[0]?.isContext).toBe(false);
  });

  it('keeps the context after a target that has parentheses', () => {
    const links = readLinks('(see [one](a_(b).md) and [two](#c))');

    expect(links).toEqual([
      { target: 'a_(b).md', line: 1, isContext: true },
      { target: '#c', line: 1, isContext: true }
    ]);
  });

  it('forgets the parentheses of an unfinished target at the next line', () => {
    expect(readLinks(documentOf('[one](a_(b', 'and [two](#c)'))).toEqual([
      { target: '#c', line: 2, isContext: false }
    ]);
  });

  it('leaves the title of a link out of its target', () => {
    expect(readLinks('[one](a.md "A title")')[0]?.target).toBe('a.md');
  });

  it.each([
    ['a code span', 'Write `[one](#a)`.'],
    ['a code fence', documentOf('```', '[one](#a)', '```')],
    ['a web address', '[one](https://example.com/a)'],
    ['an email address', '[one](mailto:a@example.com)'],
    ['a phone number', '[one](tel:+34600000000)']
  ])('leaves out the link of %s', (_case, text) => {
    expect(readLinks(text)).toEqual([]);
  });
});
