import type { Brand } from '../../../shared/domain/valueObject/Brand.js';
import { createIdGenerator } from '../../../shared/domain/valueObject/BrandedId.js';

export type LocationAccessId = Brand<string, 'LocationAccessId'>;

const generator = createIdGenerator<LocationAccessId>('LocationAccessId');

export function createLocationAccessId(value: string): LocationAccessId {
  return generator.create(value);
}

export function randomLocationAccessId(): LocationAccessId {
  return generator.random();
}
