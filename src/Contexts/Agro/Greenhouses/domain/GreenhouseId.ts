import type { Brand } from '../../../shared/domain/valueObject/Brand.js';
import { createIdGenerator } from '../../../shared/domain/valueObject/BrandedId.js';

export type GreenhouseId = Brand<string, 'GreenhouseId'>;

const generator = createIdGenerator<GreenhouseId>('GreenhouseId');

export function createGreenhouseId(value: string): GreenhouseId {
  return generator.create(value);
}

export function randomGreenhouseId(): GreenhouseId {
  return generator.random();
}
