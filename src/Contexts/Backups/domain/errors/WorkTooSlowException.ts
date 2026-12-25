import { DomainException } from '../../../shared/domain/errors/index.js';

export class WorkTooSlowException extends DomainException {
  constructor(milliseconds: number) {
    super(`It took more than ${milliseconds} ms`);
  }
}
