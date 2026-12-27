import path from 'node:path';

import type { ConventionFinding } from './conventionChecks.js';
import { type MarkdownLink, readHeadings, readLinks } from './markdownLinks.js';
import {
  compareIterationIds,
  type IterationRange,
  type Mark,
  type PhaseGroup,
  type PhaseRow,
  readEntries,
  readNextUp,
  readPhaseTable,
  type RoadmapEntry
} from './roadmapDocument.js';

export interface RoadmapSources {
  trackedPaths: ReadonlySet<string>;
  readFile: (path: string) => string;
}

export const ROADMAP_PATH = 'docs/roadmap.md';

const STATUS_FORM = /^(✅ Delivered|🟡 Partial|⬜ Pending)(?=$|[\s\p{P}])/u;

const STATUS_FORMS = '"✅ Delivered", "🟡 Partial" or "⬜ Pending"';

const MARK_OF_FORM: Readonly<Record<string, Mark>> = {
  '✅ Delivered': '✅',
  '🟡 Partial': '🟡',
  '⬜ Pending': '⬜'
};

const CELL_EXAMPLE = '"79–82b ✅ · 82c ⬜ (a note)"';

const findingWith =
  (convention: string) =>
  (line: number | undefined, instruction: string): ConventionFinding => ({
    path: ROADMAP_PATH,
    ...(line !== undefined && { line }),
    convention,
    instruction
  });

const statusFinding = findingWith('Roadmap status');
const entryFinding = findingWith('Roadmap entry');
const phasesFinding = findingWith('Roadmap phases');
const nextUpFinding = findingWith('Roadmap next up');
const linkFinding = findingWith('Roadmap links');

const markOfText = (status: string): Mark | undefined =>
  MARK_OF_FORM[STATUS_FORM.exec(status)?.[1] ?? ''];

const markOf = ({ statuses }: RoadmapEntry): Mark | undefined => {
  const [status, ...others] = statuses;
  return status === undefined || others.length > 0
    ? undefined
    : markOfText(status.text);
};

const checkEntryStatus = (entry: RoadmapEntry): ConventionFinding[] => {
  const [status, repeated] = entry.statuses;

  if (status === undefined) {
    return [
      statusFinding(
        entry.line,
        `"${entry.title}" has no status: add a line "- **Status**:" with ${STATUS_FORMS}.`
      )
    ];
  }
  if (repeated !== undefined) {
    return [
      statusFinding(
        repeated.line,
        `"${entry.title}" has more than one status: keep one line with ${STATUS_FORMS}.`
      )
    ];
  }
  return markOfText(status.text) === undefined
    ? [
        statusFinding(
          status.line,
          `The status of "${entry.title}" has to start with ${STATUS_FORMS}.`
        )
      ]
    : [];
};

const checkEntryIds = (
  entries: readonly RoadmapEntry[]
): ConventionFinding[] => {
  const seen = new Set<string>();

  return entries
    .filter(({ kind }) => kind === 'iteration')
    .flatMap(({ id, line, title }) => {
      if (id === undefined) {
        return [
          entryFinding(
            line,
            `The id of "${title}" cannot be read: write "## Iteration <number><letters>: <title>".`
          )
        ];
      }
      if (seen.has(id)) {
        return [
          entryFinding(
            line,
            `The id of "${title}" is already in use: give the iteration another one.`
          )
        ];
      }
      seen.add(id);
      return [];
    });
};

export function checkStatuses(content: string): ConventionFinding[] {
  const entries = readEntries(content);
  return [...entries.flatMap(checkEntryStatus), ...checkEntryIds(entries)];
}

const isWithin = (id: string, { from, to }: IterationRange): boolean =>
  compareIterationIds(from, id) <= 0 && compareIterationIds(id, to) <= 0;

const idsNamedIn = (
  { ranges }: PhaseGroup,
  knownIds: readonly string[]
): string[] =>
  ranges.flatMap((range) => [
    ...new Set([
      range.from,
      ...knownIds.filter((id) => isWithin(id, range)),
      range.to
    ])
  ]);

const expectedRowMark = (groups: readonly PhaseGroup[]): Mark => {
  const [mark, ...others] = new Set(groups.map((group) => group.mark));
  return mark === undefined || others.length > 0 ? '🟡' : mark;
};

const checkRowMark = ({
  line,
  groups,
  mark
}: PhaseRow): ConventionFinding[] => {
  if (mark === undefined) {
    return [
      phasesFinding(
        line,
        'The status of the phase cannot be read: write only ✅, 🟡 or ⬜.'
      )
    ];
  }
  if (groups === undefined) {
    return [
      phasesFinding(
        line,
        `The iterations of the phase cannot be read: write them as ${CELL_EXAMPLE}, with any other text inside the note.`
      )
    ];
  }
  const expected = expectedRowMark(groups);
  return mark === expected
    ? []
    : [
        phasesFinding(
          line,
          `The phase is marked ${mark} and its iterations give ${expected}: change its status to ${expected}.`
        )
      ];
};

const checkNamedIteration = (
  { line, id, mark }: { line: number; id: string; mark: Mark },
  entriesById: ReadonlyMap<string, RoadmapEntry>
): ConventionFinding[] => {
  const entry = entriesById.get(id);
  if (entry === undefined) {
    return [
      phasesFinding(
        line,
        `Iteration ${id} has no section: remove it from the phase or write its section.`
      )
    ];
  }
  const status = markOf(entry);
  return status === undefined || status === mark
    ? []
    : [
        phasesFinding(
          line,
          `Iteration ${id} is marked ${mark} and its status is ${status}: make them agree.`
        )
      ];
};

export function checkPhases(content: string): ConventionFinding[] {
  const rows = readPhaseTable(content);
  if (rows === undefined) {
    return [
      phasesFinding(
        undefined,
        'There is no table of phases: add one with the columns Phase, Iterations and Status.'
      )
    ];
  }

  const entriesById = new Map(
    readEntries(content).flatMap((entry) =>
      entry.id === undefined ? [] : [[entry.id, entry] as const]
    )
  );
  const knownIds = [...entriesById.keys()];
  const timesNamed = new Map<string, number>();

  const rowFindings = rows.flatMap((row) => [
    ...checkRowMark(row),
    ...(row.groups ?? []).flatMap((group) =>
      idsNamedIn(group, knownIds).flatMap((id) => {
        const times = (timesNamed.get(id) ?? 0) + 1;
        timesNamed.set(id, times);

        return times > 1
          ? [
              phasesFinding(
                row.line,
                `Iteration ${id} appears more than once in the table: name it once.`
              )
            ]
          : checkNamedIteration(
              { line: row.line, id, mark: group.mark },
              entriesById
            );
      })
    )
  ]);

  const missing = [...entriesById]
    .filter(([id]) => !timesNamed.has(id))
    .map(([id, { line }]) =>
      phasesFinding(
        line,
        `Iteration ${id} is not in the table of phases: add it to its phase.`
      )
    );

  return [...rowFindings, ...missing];
}

export function checkNextUp(content: string): ConventionFinding[] {
  const block = readNextUp(content);
  if (block === undefined || block.items.length === 0) {
    return [
      nextUpFinding(
        block?.line,
        'There is no "Next up" list: write "**Next up" and a numbered list, and end the block with "---".'
      )
    ];
  }

  const entriesByLink = new Map(
    readEntries(content).map((entry) => [`#${entry.anchor}`, entry])
  );
  const namesEntry = ({ target, isContext }: MarkdownLink): boolean =>
    !isContext && entriesByLink.has(target);

  const itemsWithoutEntry = block.items
    .filter(({ links }) => !links.some(namesEntry))
    .map(({ line }) =>
      nextUpFinding(
        line,
        'The item names no entry of the roadmap: link one outside parentheses.'
      )
    );

  const deliveredEntries = block.links
    .filter(namesEntry)
    .flatMap(({ target, line }) => {
      const entry = entriesByLink.get(target);
      return entry !== undefined && markOf(entry) === '✅'
        ? [
            nextUpFinding(
              line,
              `"${entry.title}" is delivered: remove it, or name it inside parentheses if it is only context.`
            )
          ]
        : [];
    });

  return [...itemsWithoutEntry, ...deliveredEntries];
}

const anchorsOf = (content: string): Set<string> =>
  new Set(readHeadings(content).map(({ anchor }) => anchor));

const isTracked = (
  target: string,
  trackedPaths: ReadonlySet<string>
): boolean =>
  trackedPaths.has(target) ||
  [...trackedPaths].some((tracked) => tracked.startsWith(`${target}/`));

export function checkLinks(
  content: string,
  { trackedPaths, readFile }: RoadmapSources
): ConventionFinding[] {
  const ownAnchors = anchorsOf(content);

  const problemOf = (target: string): string | undefined => {
    const [file = '', section] = target.split('#');
    if (file === '') {
      return ownAnchors.has(section ?? '')
        ? undefined
        : 'no heading of the roadmap gives that section';
    }

    const filePath = path.posix
      .join(path.posix.dirname(ROADMAP_PATH), file)
      .replace(/\/$/, '');
    if (!isTracked(filePath, trackedPaths)) {
      return `git tracks no "${filePath}"; correct the path, or run "git add" if the file is new`;
    }

    return section === undefined ||
      !filePath.endsWith('.md') ||
      anchorsOf(readFile(filePath)).has(section)
      ? undefined
      : `no heading of "${filePath}" gives that section`;
  };

  return readLinks(content).flatMap(({ target, line }) => {
    const problem = problemOf(target);
    return problem === undefined
      ? []
      : [linkFinding(line, `The link "${target}" is broken: ${problem}.`)];
  });
}

export function checkTrackedFiles(
  trackedPaths: ReadonlySet<string>
): ConventionFinding[] {
  return trackedPaths.size > 0
    ? []
    : [
        {
          path: 'scripts/validate-conventions.ts',
          convention: 'Tracked files',
          instruction:
            'The list of files that git tracks is empty: run the check with "npm run lint:conventions" inside the repository.'
        }
      ];
}

export function checkRoadmap(
  content: string,
  sources: RoadmapSources
): ConventionFinding[] {
  const untracked = checkTrackedFiles(sources.trackedPaths);

  return [
    ...untracked,
    ...checkStatuses(content),
    ...checkPhases(content),
    ...checkNextUp(content),
    ...(untracked.length > 0 ? [] : checkLinks(content, sources))
  ];
}
