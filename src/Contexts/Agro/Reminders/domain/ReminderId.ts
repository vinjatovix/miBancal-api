import type { Brand } from '../../../shared/domain/valueObject/Brand.js';
import { createIdGenerator } from '../../../shared/domain/valueObject/BrandedId.js';

export type ReminderId = Brand<string, 'ReminderId'>;

const generator = createIdGenerator<ReminderId>('ReminderId');

export function createReminderId(value: string): ReminderId {
  return generator.create(value);
}

export function randomReminderId(): ReminderId {
  return generator.random();
}
