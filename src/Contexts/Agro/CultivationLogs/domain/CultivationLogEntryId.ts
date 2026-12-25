import type { Brand } from '../../../shared/domain/valueObject/Brand.js';
import { createIdGenerator } from '../../../shared/domain/valueObject/BrandedId.js';

export type CultivationLogEntryId = Brand<string, 'CultivationLogEntryId'>;

const generator = createIdGenerator<CultivationLogEntryId>(
  'CultivationLogEntryId'
);

export function createCultivationLogEntryId(
  value: string
): CultivationLogEntryId {
  return generator.create(value);
}

export function randomCultivationLogEntryId(): CultivationLogEntryId {
  return generator.random();
}
