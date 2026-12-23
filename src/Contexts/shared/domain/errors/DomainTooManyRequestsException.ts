import { DomainException } from './DomainException.js';

export class DomainTooManyRequestsException extends DomainException {
  constructor(message = 'Too many requests', errors?: Record<string, string>) {
    super(message, errors);
  }
}
