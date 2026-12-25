import type { Brand } from '../../../shared/domain/valueObject/Brand.js';
import { createIdGenerator } from '../../../shared/domain/valueObject/BrandedId.js';

export type InvitedEmailId = Brand<string, 'InvitedEmailId'>;

const generator = createIdGenerator<InvitedEmailId>('InvitedEmailId');

export function createInvitedEmailId(value: string): InvitedEmailId {
  return generator.create(value);
}

export function randomInvitedEmailId(): InvitedEmailId {
  return generator.random();
}
