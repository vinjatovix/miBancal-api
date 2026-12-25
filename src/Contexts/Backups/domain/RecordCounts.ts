import {
  EmptyDatabaseException,
  InvalidRecordCountsException
} from './errors/index.js';

export const RECORD_KINDS = [
  'accounts',
  'locations',
  'beds',
  'plants'
] as const;

export type RecordKind = (typeof RECORD_KINDS)[number];

export type RecordCountsPrimitives = Record<RecordKind, number>;

export type RecordLoss = {
  recordKind: RecordKind;
  previousCount: number;
  currentCount: number;
};

const LOSS_PERCENTAGE = 20;
const COUNT_TEXT = /^\d+$/;

/** `plants` is the catalog, not the plants of the growers. */
const NEVER_EMPTY_COLLECTIONS = ['users', 'plants'] as const;

const mapKinds = <T>(
  valueOf: (recordKind: RecordKind) => T
): Record<RecordKind, T> => ({
  accounts: valueOf('accounts'),
  locations: valueOf('locations'),
  beds: valueOf('beds'),
  plants: valueOf('plants')
});

const parseCount = (recordKind: RecordKind, text?: string): number => {
  if (text === undefined || !COUNT_TEXT.test(text)) {
    throw new InvalidRecordCountsException(recordKind);
  }

  return Number(text);
};

const isSuddenLoss = (previous: number, current: number): boolean =>
  previous > 0 && (previous - current) * 100 >= previous * LOSS_PERCENTAGE;

export class RecordCounts {
  private constructor(private readonly counts: RecordCountsPrimitives) {
    for (const recordKind of RECORD_KINDS) {
      const count = counts[recordKind];
      if (!Number.isSafeInteger(count) || count < 0) {
        throw new InvalidRecordCountsException(recordKind);
      }
    }
  }

  static fromPrimitives(counts: RecordCountsPrimitives): RecordCounts {
    return new RecordCounts(mapKinds((kind) => counts[kind]));
  }

  static fromTexts(
    texts: Readonly<Record<string, string | undefined>>
  ): RecordCounts {
    return new RecordCounts(mapKinds((kind) => parseCount(kind, texts[kind])));
  }

  toPrimitives(): RecordCountsPrimitives {
    return { ...this.counts };
  }

  toTexts(): Record<RecordKind, string> {
    return mapKinds((kind) => String(this.counts[kind]));
  }

  lossesSince(previous: RecordCounts): RecordLoss[] {
    return RECORD_KINDS.map((recordKind) => ({
      recordKind,
      previousCount: previous.counts[recordKind],
      currentCount: this.counts[recordKind]
    })).filter(({ previousCount, currentCount }) =>
      isSuddenLoss(previousCount, currentCount)
    );
  }
}

/** A wrong or empty database must not count as a correct copy. */
export const assertDatabaseHasContent = (
  collections: readonly { name: string; documents: number }[]
): void => {
  for (const required of NEVER_EMPTY_COLLECTIONS) {
    const found = collections.find(({ name }) => name === required);
    if (found === undefined || found.documents === 0) {
      throw new EmptyDatabaseException(required);
    }
  }
};
