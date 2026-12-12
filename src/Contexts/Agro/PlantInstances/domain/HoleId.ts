import { InvalidArgumentException } from '../../../shared/domain/errors/index.js';
import type { Brand } from '../../../shared/domain/valueObject/Brand.js';
import { UuidValidator } from '../../../shared/domain/valueObject/UuidValidator.js';

export type HoleId = Brand<string, 'HoleId'>;

export function createHoleId(value: string): HoleId {
  const normalized = value.trim().toLowerCase();

  if (!UuidValidator.isValid(normalized)) {
    throw new InvalidArgumentException('HoleId is not a valid UUID', {
      holeId: 'must be a UUID'
    });
  }

  return normalized as HoleId;
}
