import { DomainUnprocessableEntityException } from '../../../../shared/domain/errors/index.js';

export class InvalidDateRangeError extends DomainUnprocessableEntityException {
  constructor(message = 'Invalid weather history date range') {
    super(message);
  }
}
