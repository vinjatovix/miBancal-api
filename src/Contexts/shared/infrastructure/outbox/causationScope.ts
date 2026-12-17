import { AsyncLocalStorage } from 'node:async_hooks';

const causationStorage = new AsyncLocalStorage<string>();

export const runWithCausation = <T>(
  eventId: string,
  operation: () => Promise<T>
): Promise<T> => causationStorage.run(eventId, operation);

export const currentCausationId = (): string | undefined =>
  causationStorage.getStore();
