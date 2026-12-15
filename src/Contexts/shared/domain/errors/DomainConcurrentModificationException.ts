import { DomainConflictException } from './DomainConflictException.js';

export class DomainConcurrentModificationException extends DomainConflictException {
  constructor(
    message = 'The resource was modified concurrently, try again',
    errors?: Record<string, string>
  ) {
    super(message, errors ?? { conflictType: 'concurrentModification' });
  }
}
