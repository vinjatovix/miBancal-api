import { DomainException } from '../../../shared/domain/errors/index.js';

export class InvalidCopyNameException extends DomainException {
  constructor() {
    super('The parts given do not form the name of a copy');
  }
}
