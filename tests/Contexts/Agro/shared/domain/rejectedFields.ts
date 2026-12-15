import type { RejectField } from '../../../../../src/Contexts/Agro/shared/domain/citations/index.js';
import { TestError } from '../../../../../src/shared/errors/index.js';

export const rejectedFields = (
  check: (reject: RejectField) => void
): string[] => {
  const fields: string[] = [];
  const reject: RejectField = (field) => {
    fields.push(field);
    throw new TestError(field);
  };

  try {
    check(reject);
  } catch (error) {
    if (!(error instanceof TestError)) throw error;
  }

  return fields;
};
