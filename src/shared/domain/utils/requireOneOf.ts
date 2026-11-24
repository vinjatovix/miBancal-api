import { InvalidArgumentException } from '../../../Contexts/shared/domain/errors/index.js';

const isOneOf = <T extends string>(
  allowed: readonly T[],
  value: string
): value is T => (allowed as readonly string[]).includes(value);

/**
 * A text from a closed set, matched exactly. `path` names the field in the
 * error so domain and request-schema rejections point at the same key.
 */
export const requireOneOf = <T extends string>(
  allowed: readonly T[],
  value: string,
  path: string
): T => {
  if (isOneOf(allowed, value)) return value;

  const reason = `must be one of: ${allowed.join(', ')}`;
  throw new InvalidArgumentException(`${path} ${reason}`, { [path]: reason });
};
