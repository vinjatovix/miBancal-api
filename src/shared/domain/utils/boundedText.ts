import { InvalidArgumentException } from '../../../Contexts/shared/domain/errors/index.js';

export const boundedText = (
  value: string,
  field: string,
  maxLength: number
): string => {
  const trimmed = value.trim();

  if (trimmed.length === 0 || trimmed.length > maxLength) {
    const rule = `must be between 1 and ${maxLength} characters and not blank`;

    throw new InvalidArgumentException(`${field} ${rule}`, { [field]: rule });
  }

  return trimmed;
};
