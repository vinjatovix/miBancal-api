import {
  DomainConcurrentModificationException,
  DomainException,
  DomainServiceUnavailableException
} from '../../domain/errors/index.js';
import type { ConsumerDispatchFailure } from './ConsumerDispatchFailure.js';

const RETRYABLE_DOMAIN_EXCEPTIONS = [
  DomainServiceUnavailableException,
  DomainConcurrentModificationException
] as const;

export class FailureClassifier {
  public isNonRetryable(error: unknown): boolean {
    return (
      error instanceof DomainException &&
      !RETRYABLE_DOMAIN_EXCEPTIONS.some((type) => error instanceof type)
    );
  }

  public isAggregateNonRetryable(failure: ConsumerDispatchFailure): boolean {
    return (
      failure.failures.length > 0 &&
      failure.failures.every((entry) => this.isNonRetryable(entry.error))
    );
  }
}
