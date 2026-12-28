import { Binary } from 'mongodb';

import { fromMongoId } from '../../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';

/** A stored value with its ids as text and its dates in ISO format. */
export const plainValue = (value: unknown): unknown => {
  if (value instanceof Binary) return fromMongoId(value);
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(plainValue);
  if (typeof value !== 'object' || value === null) return value;

  return Object.fromEntries(
    Object.entries(value).map(([key, nested]) => [key, plainValue(nested)])
  );
};
