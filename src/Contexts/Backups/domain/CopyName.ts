import { InvalidCopyNameException } from './errors/index.js';

const PATTERN =
  /^agro-(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z-[\da-f]{8}\.tar\.gz\.age$/;

const compactUtc = (date: Date): string =>
  date
    .toISOString()
    .replace(/\.\d{3}Z$/, 'Z')
    .replaceAll(/[-:]/g, '');

/** Names sort by date, so the most recent copy is the last name in order. */
export class CopyName {
  private constructor(
    public readonly value: string,
    public readonly createdAt: Date
  ) {}

  static create(createdAt: Date, randomPart: string): CopyName {
    const name = CopyName.parse(
      `agro-${compactUtc(createdAt)}-${randomPart}.tar.gz.age`
    );
    if (name === undefined) throw new InvalidCopyNameException();

    return name;
  }

  static parse(text: string): CopyName | undefined {
    const match = PATTERN.exec(text);
    if (match === null) return undefined;

    const [, year, month, day, hours, minutes, seconds] = match;
    const createdAt = new Date(
      `${year}-${month}-${day}T${hours}:${minutes}:${seconds}Z`
    );
    const isRealDate =
      !Number.isNaN(createdAt.getTime()) &&
      text.startsWith(`agro-${compactUtc(createdAt)}-`);

    return isRealDate ? new CopyName(text, createdAt) : undefined;
  }

  static mostRecent(texts: readonly string[]): CopyName | undefined {
    let latest: CopyName | undefined;
    for (const text of texts) {
      const name = CopyName.parse(text);
      if (name === undefined) continue;
      if (latest === undefined || name.value > latest.value) latest = name;
    }

    return latest;
  }
}
