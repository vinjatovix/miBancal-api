import type { Brand } from '../../../shared/domain/valueObject/Brand.js';
import { createIdGenerator } from '../../../shared/domain/valueObject/BrandedId.js';

export type LocationInvitationId = Brand<string, 'LocationInvitationId'>;

const generator = createIdGenerator<LocationInvitationId>(
  'LocationInvitationId'
);

export function createLocationInvitationId(
  value: string
): LocationInvitationId {
  return generator.create(value);
}

export function randomLocationInvitationId(): LocationInvitationId {
  return generator.random();
}
