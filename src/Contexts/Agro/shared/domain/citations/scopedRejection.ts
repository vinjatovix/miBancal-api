import { InvalidArgumentException } from '../../../../shared/domain/errors/index.js';
import type { RejectField } from './normaliseCitations.js';

export const CITATION_TEXT_MAX_LENGTH = 2000;

export type ScopedRejection = {
  readonly reject: RejectField;
  readonly text: (value: string, field: string) => string;
};

export const scopedRejection = (scope: string): ScopedRejection => {
  const reject: RejectField = (field, reason) => {
    const path = `${scope}.${field}`;
    throw new InvalidArgumentException(`${path} ${reason}`, { [path]: reason });
  };

  const text = (value: string, field: string): string => {
    const trimmed = value.trim();
    if (!trimmed) reject(field, 'cannot be blank');
    if (trimmed.length > CITATION_TEXT_MAX_LENGTH) {
      reject(field, `cannot exceed ${CITATION_TEXT_MAX_LENGTH} characters`);
    }
    return trimmed;
  };

  return { reject, text };
};
