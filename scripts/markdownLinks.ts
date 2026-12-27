export interface MarkdownLine {
  number: number;
  text: string;
}

export interface MarkdownHeading {
  level: number;
  text: string;
  line: number;
  anchor: string;
}

export interface MarkdownLink {
  target: string;
  line: number;
  isContext: boolean;
}

const FENCE = /^\s*(`{3,}|~{3,})/;

const HEADING = /^(#{1,6})\s+(\S.*)$/;

const LINK_WITH_TEXT = /\[([^[\]]*)\]\([^()]*\)/g;

const EMPHASIS = /(?<kept>`[^`]*`|(?<=[\p{L}\p{N}])_+(?=[\p{L}\p{N}]))|_+/gu;

const DROPPED_FROM_ANCHORS = /[^\p{L}\p{M}\p{N}_\- ]/gu;

const PARAGRAPH_START = /^\s*(?:$|#|\||[-*+]\s|\d+[.)]\s)/;

const INLINE_TOKEN = /\\.|`[^`]*`|\]\(|[()]/g;

const LINK_OPENING = '](';

const SCHEME = /^[a-z][a-z\d+.-]*:/i;

const readFence = (
  text: string
): { marker: string; info: string } | undefined => {
  const [start, marker] = FENCE.exec(text) ?? [];
  if (start === undefined || marker === undefined) return undefined;

  const info = text.slice(start.length).trim();
  const isCodeSpan = marker.startsWith('`') && info.includes('`');

  return isCodeSpan ? undefined : { marker, info };
};

export function readProseLines(content: string): MarkdownLine[] {
  const prose: MarkdownLine[] = [];
  let openFence: string | undefined;

  for (const [index, text] of content.split('\n').entries()) {
    const fence = readFence(text);

    if (openFence !== undefined) {
      if (fence?.marker.startsWith(openFence) && fence.info === '') {
        openFence = undefined;
      }
    } else if (fence === undefined) {
      prose.push({ number: index + 1, text });
    } else {
      openFence = fence.marker;
    }
  }

  return prose;
}

const slugOf = (heading: string): string =>
  heading
    .replaceAll(LINK_WITH_TEXT, '$1')
    .replaceAll(EMPHASIS, '$<kept>')
    .toLowerCase()
    .replaceAll(DROPPED_FROM_ANCHORS, '')
    .replaceAll(' ', '-');

export function readHeadings(content: string): MarkdownHeading[] {
  const timesSeen = new Map<string, number>();

  return readProseLines(content).flatMap(({ number, text }) => {
    const [, hashes, title] = HEADING.exec(text) ?? [];
    if (hashes === undefined || title === undefined) return [];

    const headingText = title.trim();
    const slug = slugOf(headingText);
    const repetition = timesSeen.get(slug) ?? 0;
    timesSeen.set(slug, repetition + 1);

    return [
      {
        level: hashes.length,
        text: headingText,
        line: number,
        anchor: repetition === 0 ? slug : `${slug}-${repetition}`
      }
    ];
  });
}

const depthAfter = (token: string, depth: number): number => {
  if (token === '(') return depth + 1;
  return token === ')' ? Math.max(0, depth - 1) : depth;
};

const readLineLinks = (
  { number, text }: MarkdownLine,
  depthBefore: number
): { links: MarkdownLink[]; depth: number } => {
  const links: MarkdownLink[] = [];
  let depth = depthBefore;
  let target: { start: number; depth: number } | undefined;

  for (const { 0: token, index } of text.matchAll(INLINE_TOKEN)) {
    if (token === LINK_OPENING) {
      target ??= { start: index + token.length, depth };
    } else if (token === ')' && target?.depth === depth) {
      const [address = ''] = text.slice(target.start, index).split(' ');
      links.push({ target: address, line: number, isContext: depth > 0 });
      target = undefined;
    } else {
      depth = depthAfter(token, depth);
    }
  }

  return { links, depth: target?.depth ?? depth };
};

export function readLinks(content: string): MarkdownLink[] {
  const links: MarkdownLink[] = [];
  let depth = 0;

  for (const line of readProseLines(content)) {
    const read = readLineLinks(
      line,
      PARAGRAPH_START.test(line.text) ? 0 : depth
    );
    links.push(...read.links);
    depth = read.depth;
  }

  return links.filter(({ target }) => !SCHEME.test(target));
}
