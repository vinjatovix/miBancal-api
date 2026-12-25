import {
  IncompleteCopyException,
  InvalidManifestException
} from './errors/index.js';

const FORMAT_VERSION = 1;
const SHA256 = /^[\da-f]{64}$/;

export type CollectionSummary = {
  name: string;
  documents: number;
  indexes: number;
  /** Of the file with the documents. */
  sha256: string;
};

export type CopyManifestPrimitives = {
  formatVersion: number;
  createdAt: string;
  database: string;
  serverVersion: string;
  appVersion: string;
  collections: CollectionSummary[];
};

export type CopyManifestContent = {
  createdAt: Date;
  database: string;
  serverVersion: string;
  appVersion: string;
  collections: readonly CollectionSummary[];
};

const toRecord = (value: unknown, what: string): Record<string, unknown> => {
  if (typeof value !== 'object' || value === null) {
    throw new InvalidManifestException(`${what} is not an object`);
  }

  return value as Record<string, unknown>;
};

const requiredText = (value: unknown, field: string): string => {
  if (typeof value !== 'string' || value === '') {
    throw new InvalidManifestException(`${field} is not a text`);
  }

  return value;
};

const requiredCount = (value: unknown, field: string): number => {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new InvalidManifestException(`${field} is not a count`);
  }

  return value;
};

const requiredDate = (value: unknown, field: string): Date => {
  const date = new Date(requiredText(value, field));
  if (Number.isNaN(date.getTime())) {
    throw new InvalidManifestException(`${field} is not a date`);
  }

  return date;
};

const toSummary = (value: unknown): CollectionSummary => {
  const collection = toRecord(value, 'A collection');
  const sha256 = requiredText(collection.sha256, 'sha256');
  if (!SHA256.test(sha256)) {
    throw new InvalidManifestException('sha256 is not a hash');
  }

  return {
    name: requiredText(collection.name, 'name'),
    documents: requiredCount(collection.documents, 'documents'),
    indexes: requiredCount(collection.indexes, 'indexes'),
    sha256
  };
};

const byName = (
  collections: readonly CollectionSummary[]
): Map<string, CollectionSummary> =>
  new Map(collections.map((collection) => [collection.name, collection]));

export class CopyManifest {
  private constructor(private readonly content: CopyManifestContent) {
    const names = new Set(content.collections.map(({ name }) => name));
    if (names.size !== content.collections.length) {
      throw new InvalidManifestException('a collection is listed twice');
    }
  }

  static create(content: CopyManifestContent): CopyManifest {
    return new CopyManifest(content);
  }

  static fromPrimitives(value: unknown): CopyManifest {
    const manifest = toRecord(value, 'The manifest');
    if (manifest.formatVersion !== FORMAT_VERSION) {
      throw new InvalidManifestException(
        `this version of the application reads only the format ${FORMAT_VERSION}`
      );
    }
    if (!Array.isArray(manifest.collections)) {
      throw new InvalidManifestException('collections is not a list');
    }

    return new CopyManifest({
      createdAt: requiredDate(manifest.createdAt, 'createdAt'),
      database: requiredText(manifest.database, 'database'),
      serverVersion: requiredText(manifest.serverVersion, 'serverVersion'),
      appVersion: requiredText(manifest.appVersion, 'appVersion'),
      collections: manifest.collections.map(toSummary)
    });
  }

  get createdAt(): Date {
    return this.content.createdAt;
  }

  get database(): string {
    return this.content.database;
  }

  get collections(): readonly CollectionSummary[] {
    return this.content.collections;
  }

  get totalDocuments(): number {
    return this.collections.reduce(
      (total, { documents }) => total + documents,
      0
    );
  }

  toPrimitives(): CopyManifestPrimitives {
    return {
      formatVersion: FORMAT_VERSION,
      createdAt: this.createdAt.toISOString(),
      database: this.database,
      serverVersion: this.content.serverVersion,
      appVersion: this.content.appVersion,
      collections: this.collections.map((collection) => ({ ...collection }))
    };
  }

  assertComplete(found: readonly CollectionSummary[]): void {
    const foundByName = byName(found);
    const listedByName = byName(this.collections);

    for (const { name } of found) {
      if (!listedByName.has(name)) {
        throw new IncompleteCopyException(`${name} is not in its manifest`);
      }
    }
    for (const listed of this.collections) {
      this.assertEqual(listed, foundByName.get(listed.name));
    }
  }

  private assertEqual(
    listed: CollectionSummary,
    found: CollectionSummary | undefined
  ): void {
    if (found === undefined) {
      throw new IncompleteCopyException(`${listed.name} is missing`);
    }
    const isEqual =
      found.documents === listed.documents &&
      found.indexes === listed.indexes &&
      found.sha256 === listed.sha256;
    if (!isEqual) {
      throw new IncompleteCopyException(
        `${listed.name} is different from its manifest`
      );
    }
  }
}
