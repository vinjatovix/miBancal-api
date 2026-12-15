import { DomainException } from './DomainException.js';

export class DomainUnprocessableEntityException extends DomainException {
  constructor(
    message = 'Unprocessable Entity',
    errors?: Record<string, string>
  ) {
    super(message, errors);
  }
}
