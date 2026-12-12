import { InvalidArgumentException } from '../../../../shared/domain/errors/index.js';

const EMERGENCE_PATH = 'emergence';

const EMERGENCE_TEXT_MAX_LENGTH = 2000;

export function rejectEmergenceField(field: string, reason: string): never {
  const path = `${EMERGENCE_PATH}.${field}`;
  throw new InvalidArgumentException(`${path} ${reason}`, { [path]: reason });
}

export function emergenceText(value: string, field: string): string {
  const trimmed = value.trim();
  if (!trimmed) rejectEmergenceField(field, 'cannot be blank');
  if (trimmed.length > EMERGENCE_TEXT_MAX_LENGTH) {
    rejectEmergenceField(
      field,
      `cannot exceed ${EMERGENCE_TEXT_MAX_LENGTH} characters`
    );
  }
  return trimmed;
}
