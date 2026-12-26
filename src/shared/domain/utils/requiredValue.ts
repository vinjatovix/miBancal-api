import { InvalidArgumentException } from '../../../Contexts/shared/domain/errors/index.js';

export const requiredValue = <T>(
  value: T | null | undefined,
  path: string
): T => {
  if (value === undefined || value === null) {
    throw new InvalidArgumentException(`${path} is required`);
  }
  return value;
};
