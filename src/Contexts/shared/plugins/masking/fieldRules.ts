export const REDACTED = '[REDACTED]';

export type FieldKind = 'exception' | 'sensitive' | 'cell' | 'other';

const CATEGORY_WORDS = [
  'password',
  'token',
  'authorization',
  'cookie',
  'secret',
  'apikey',
  'email',
  'latitude',
  'longitude',
  'position',
  'coordinates',
  'username'
] as const;

const EXCEPTIONS: ReadonlySet<string> = new Set([
  'resumetoken',
  'emailvalidated'
]);

const TRUNCATIONS: ReadonlyMap<string, FieldKind> = new Map([['cell', 'cell']]);

const SEPARATORS = /[-_]/g;

// About 5 km: enough to place a weather entry, too coarse to place a garden.
const CELL_PRECISION = 5;

export const truncateCell = (cell: string): string =>
  cell.slice(0, CELL_PRECISION);

export const classifyField = (name: string): FieldKind => {
  const normalised = name.toLowerCase().replaceAll(SEPARATORS, '');

  if (EXCEPTIONS.has(normalised)) return 'exception';
  if (CATEGORY_WORDS.some((word) => normalised.includes(word))) {
    return 'sensitive';
  }
  return TRUNCATIONS.get(normalised) ?? 'other';
};
