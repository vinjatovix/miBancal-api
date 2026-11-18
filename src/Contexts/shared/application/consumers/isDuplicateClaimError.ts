import { DomainConflictException } from '../../domain/errors/index.js';

const MONGO_DUPLICATE_KEY_CODE = 11000;

export function isDuplicateClaimError(error: unknown): boolean {
  if (error instanceof DomainConflictException) {
    return true;
  }

  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === MONGO_DUPLICATE_KEY_CODE
  );
}
