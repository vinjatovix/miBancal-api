import { DomainUnprocessableEntityException } from '../../../../shared/domain/errors/index.js';

export class CoordinatesRequiredError extends DomainUnprocessableEntityException {
  constructor(
    message = 'Coordinates are required to resolve weather for a site'
  ) {
    super(message);
  }
}
