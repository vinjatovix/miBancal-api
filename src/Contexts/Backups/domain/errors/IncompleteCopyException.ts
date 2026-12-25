import { DomainException } from '../../../shared/domain/errors/index.js';

export class IncompleteCopyException extends DomainException {
  constructor(detail: string) {
    super(`The copy is not complete: ${detail}`);
  }
}
