import { createHash } from 'node:crypto';

import {
  type CollectionSummary,
  InvalidCopyPackageException
} from '../../domain/index.js';
import type { PackagedCollection } from '../ports/index.js';

const countIndexes = ({ name, metadata }: PackagedCollection): number => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(metadata);
  } catch {
    parsed = undefined;
  }
  const { indexes } = (parsed ?? {}) as { indexes?: unknown };
  if (!Array.isArray(indexes)) {
    throw new InvalidCopyPackageException(`${name} has no list of indexes`);
  }

  return indexes.length;
};

export const summarizeCollection = (
  collection: PackagedCollection
): CollectionSummary => {
  const hash = createHash('sha256');
  for (const document of collection.documents) hash.update(document);

  return {
    name: collection.name,
    documents: collection.documents.length,
    indexes: countIndexes(collection),
    sha256: hash.digest('hex')
  };
};
