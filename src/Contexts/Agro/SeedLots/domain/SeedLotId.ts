import type { Brand } from '../../../shared/domain/valueObject/Brand.js';
import { createIdGenerator } from '../../../shared/domain/valueObject/BrandedId.js';

export type SeedLotId = Brand<string, 'SeedLotId'>;

const generator = createIdGenerator<SeedLotId>('SeedLotId');

export function createSeedLotId(value: string): SeedLotId {
  return generator.create(value);
}

export function randomSeedLotId(): SeedLotId {
  return generator.random();
}
