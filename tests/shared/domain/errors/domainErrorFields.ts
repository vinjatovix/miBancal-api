import { DomainException } from '../../../../src/Contexts/shared/domain/errors/index.js';

export const domainErrorFields = (action: () => unknown): string[] => {
  try {
    action();
  } catch (error) {
    if (error instanceof DomainException) {
      return Object.keys(error.errors ?? {});
    }
    throw error;
  }

  throw new Error('domainErrorFields: the action did not throw');
};
