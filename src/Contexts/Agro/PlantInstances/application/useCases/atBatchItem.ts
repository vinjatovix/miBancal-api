import { InvalidArgumentException } from '../../../../shared/domain/errors/index.js';

const prefixedFields = (
  errors: Record<string, string>,
  prefix: string
): Record<string, string> =>
  Object.fromEntries(
    Object.entries(errors).map(([field, detail]) => [
      `${prefix}${field}`,
      detail
    ])
  );

export const atBatchItem = <T>(index: number, run: () => T): T => {
  try {
    return run();
  } catch (error) {
    if (error instanceof InvalidArgumentException && error.errors) {
      throw new InvalidArgumentException(
        error.message,
        prefixedFields(error.errors, `items.${index}.`)
      );
    }

    throw error;
  }
};
