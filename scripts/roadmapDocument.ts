import {
  type MarkdownHeading,
  type MarkdownLine,
  type MarkdownLink,
  readHeadings,
  readLinks,
  readProseLines
} from './markdownLinks.js';

export type Mark = '✅' | '🟡' | '⬜';

export interface RoadmapStatus {
  line: number;
  text: string;
}

export interface RoadmapEntry {
  kind: 'iteration' | 'tooling';
  id?: string;
  title: string;
  anchor: string;
  line: number;
  statuses: RoadmapStatus[];
}

export interface IterationRange {
  from: string;
  to: string;
}

export interface PhaseGroup {
  ranges: IterationRange[];
  mark: Mark;
}

export interface PhaseRow {
  line: number;
  groups?: PhaseGroup[];
  mark?: Mark;
}

export interface NextUpItem {
  line: number;
  links: MarkdownLink[];
}

export interface NextUpBlock {
  line: number;
  links: MarkdownLink[];
  items: NextUpItem[];
}

const MARKS: readonly Mark[] = ['✅', '🟡', '⬜'];

const ENTRY_HEADING_LEVEL = 2;
const ITERATION_HEADING = /^iteration\b/i;
const ITERATION_ID = /^Iteration (\d+[a-z]*)(?=[:\s]|$)/;
const TOOLING_PREFIX = 'Tooling:';
const STATUS_LINE = /^- \*\*Status\*\*:(.*)$/;

const PHASE_COLUMNS = ['Phase', 'Iterations', 'Status'].join('|');
const TABLE_RULE = /^\|[\s|:-]+\|$/;
const GROUP = /^(\S.*) ([✅🟡⬜])(?: \(\))?$/u;
const RANGE = /^(\d+[a-z]*)(?:–(\d+[a-z]*))?$/;

const NEXT_UP_START = '**Next up';
const NUMBERED_ITEM = /^\d+\.\s/;

const isMark = (text: string | undefined): text is Mark =>
  text !== undefined && (MARKS as readonly string[]).includes(text);

const linesBefore = (
  lines: readonly MarkdownLine[],
  isEnd: (line: MarkdownLine) => boolean
): MarkdownLine[] => {
  const end = lines.findIndex(isEnd);
  return end === -1 ? [...lines] : lines.slice(0, end);
};

const kindOf = (heading: MarkdownHeading): RoadmapEntry['kind'] | undefined => {
  if (heading.level !== ENTRY_HEADING_LEVEL) return undefined;
  if (ITERATION_HEADING.test(heading.text)) return 'iteration';
  return heading.text.startsWith(TOOLING_PREFIX) ? 'tooling' : undefined;
};

const statusesBetween = (
  lines: readonly MarkdownLine[],
  start: number,
  end: number
): RoadmapStatus[] =>
  lines
    .filter(({ number }) => number > start && number < end)
    .flatMap(({ number, text }) => {
      const status = STATUS_LINE.exec(text)?.[1];
      return status === undefined
        ? []
        : [{ line: number, text: status.trim() }];
    });

export function readEntries(content: string): RoadmapEntry[] {
  const lines = readProseLines(content);
  const sections = readHeadings(content).filter(
    ({ level }) => level <= ENTRY_HEADING_LEVEL
  );

  return sections.flatMap((heading, index) => {
    const kind = kindOf(heading);
    if (kind === undefined) return [];

    const id = ITERATION_ID.exec(heading.text)?.[1];
    const end = sections[index + 1]?.line ?? Infinity;

    return [
      {
        kind,
        ...(id !== undefined && { id }),
        title: heading.text,
        anchor: heading.anchor,
        line: heading.line,
        statuses: statusesBetween(lines, heading.line, end)
      }
    ];
  });
}

const splitId = (id: string): { number: number; suffix: string } => ({
  number: Number.parseInt(id, 10),
  suffix: id.replace(/^\d+/, '')
});

export function compareIterationIds(left: string, right: string): number {
  const a = splitId(left);
  const b = splitId(right);

  return (
    a.number - b.number ||
    a.suffix.length - b.suffix.length ||
    a.suffix.localeCompare(b.suffix, 'en')
  );
}

const emptyNotes = (cell: string): string | undefined => {
  let depth = 0;
  let text = '';

  for (const character of cell) {
    if (character === ')') depth -= 1;
    if (depth < 0) return undefined;
    if (depth === 0) text += character;
    if (character === '(') depth += 1;
  }

  return depth === 0 ? text : undefined;
};

const parseRange = (item: string): IterationRange | undefined => {
  const [, from, to = from] = RANGE.exec(item) ?? [];
  if (from === undefined || to === undefined) return undefined;

  return compareIterationIds(from, to) > 0 ? undefined : { from, to };
};

const everyDefined = <T>(items: (T | undefined)[]): T[] | undefined => {
  const defined = items.filter((item) => item !== undefined);
  return defined.length === items.length ? defined : undefined;
};

const parseGroup = (text: string): PhaseGroup | undefined => {
  const [, ids, mark] = GROUP.exec(text) ?? [];
  if (ids === undefined || !isMark(mark)) return undefined;

  const ranges = everyDefined(ids.split(', ').map(parseRange));
  return ranges && { ranges, mark };
};

export function parsePhaseCell(cell: string): PhaseGroup[] | undefined {
  const text = emptyNotes(cell);
  return text === undefined
    ? undefined
    : everyDefined(text.split(' · ').map(parseGroup));
}

const cellsOf = (row: string): string[] =>
  row
    .split('|')
    .slice(1, -1)
    .map((cell) => cell.trim());

const parsePhaseRow = ({ number, text }: MarkdownLine): PhaseRow => {
  const [, iterations = '', mark] = cellsOf(text);
  const groups = parsePhaseCell(iterations);

  return {
    line: number,
    ...(groups && { groups }),
    ...(isMark(mark) && { mark })
  };
};

export function readPhaseTable(content: string): PhaseRow[] | undefined {
  const lines = readProseLines(content);
  const header = lines.findIndex(
    ({ text }) => cellsOf(text).join('|') === PHASE_COLUMNS
  );
  if (header === -1) return undefined;

  return linesBefore(
    lines.slice(header + 1),
    ({ text }) => !text.startsWith('|')
  )
    .filter(({ text }) => !TABLE_RULE.test(text))
    .map(parsePhaseRow);
}

const itemLinesOf = (lines: readonly MarkdownLine[]): number[][] => {
  const items: number[][] = [];
  let current: number[] | undefined;

  for (const { number, text } of lines) {
    if (NUMBERED_ITEM.test(text)) {
      current = [];
      items.push(current);
    } else if (text.trim() === '') {
      current = undefined;
    }
    current?.push(number);
  }

  return items;
};

export function readNextUp(content: string): NextUpBlock | undefined {
  const lines = readProseLines(content);
  const start = lines.findIndex(({ text }) => text.startsWith(NEXT_UP_START));
  const first = lines[start];
  if (first === undefined) return undefined;

  const block = linesBefore(
    lines.slice(start),
    ({ text }) => text.trim() === '---'
  );
  const numbers = new Set(block.map(({ number }) => number));
  const links = readLinks(content).filter(({ line }) => numbers.has(line));

  return {
    line: first.number,
    links,
    items: itemLinesOf(block).map((itemLines) => ({
      line: itemLines[0] ?? first.number,
      links: links.filter(({ line }) => itemLines.includes(line))
    }))
  };
}
