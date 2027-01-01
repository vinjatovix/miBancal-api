import kafkajs from 'kafkajs';

import type { AppLogger } from '../../Contexts/shared/plugins/index.js';
import { type AbortableWait, waitUnlessAborted } from './abortableWait.js';
import { closeWithin } from './closeWithin.js';

// Node cannot see the error classes of this CommonJS package as named exports.
const { KafkaJSError } = kafkajs;

const FIRST_WAIT_MS = 5_000;
const LONGEST_WAIT_MS = 60_000;

export type JoinOutcome = 'joined' | 'aborted';

export type JoinWithRetryDependencies = {
  attempt: () => Promise<void>;
  disconnect: () => Promise<void>;
  logger: AppLogger;
  signal: AbortSignal;
  wait?: AbortableWait;
};

const comesFromKafka = (error: unknown): boolean => {
  const seen = new Set<unknown>();
  let current = error;
  while (current instanceof Error && !seen.has(current)) {
    if (current instanceof KafkaJSError) return true;
    seen.add(current);
    current = current.cause;
  }

  return false;
};

const untilAborted = async (
  work: Promise<void>,
  signal: AbortSignal
): Promise<void> => {
  let stopListening: () => void = () => undefined;
  const aborted = new Promise<void>((resolve) => {
    const onAbort = (): void => resolve();
    signal.addEventListener('abort', onAbort, { once: true });
    stopListening = () => signal.removeEventListener('abort', onAbort);
  });

  try {
    await Promise.race([work, aborted]);
  } finally {
    stopListening();
  }
};

const disconnectBeforeNextAttempt = async ({
  disconnect,
  logger,
  signal
}: JoinWithRetryDependencies): Promise<void> => {
  try {
    await untilAborted(closeWithin(disconnect), signal);
  } catch (error: unknown) {
    logger.warn(
      'Error disconnecting from Kafka between attempts at start',
      error
    );
  }
};

export const joinWithRetry = async (
  dependencies: JoinWithRetryDependencies
): Promise<JoinOutcome> => {
  const { attempt, logger, signal, wait = waitUnlessAborted } = dependencies;
  let attemptNumber = 0;
  let waitMs = FIRST_WAIT_MS;

  while (!signal.aborted) {
    attemptNumber += 1;
    try {
      await untilAborted(attempt(), signal);
      return signal.aborted ? 'aborted' : 'joined';
    } catch (error: unknown) {
      if (!comesFromKafka(error)) throw error;
      logger.warn('Kafka unavailable at start; trying again', error, {
        attempt: attemptNumber,
        waitMs
      });
    }

    await disconnectBeforeNextAttempt(dependencies);
    if (!signal.aborted) await wait(waitMs, signal);
    waitMs = Math.min(waitMs * 2, LONGEST_WAIT_MS);
  }

  return 'aborted';
};
