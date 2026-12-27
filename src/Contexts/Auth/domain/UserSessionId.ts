import type { Brand } from '../../shared/domain/valueObject/Brand.js';
import { createIdGenerator } from '../../shared/domain/valueObject/BrandedId.js';

export type UserSessionId = Brand<string, 'UserSessionId'>;

const generator = createIdGenerator<UserSessionId>('UserSessionId');

export function createUserSessionId(value: string): UserSessionId {
  return generator.create(value);
}

export function randomUserSessionId(): UserSessionId {
  return generator.random();
}
