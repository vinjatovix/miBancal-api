import { DomainException } from '../../../shared/domain/errors/index.js';

export class CopyNotStoredException extends DomainException {
  constructor(detail: string) {
    super(`The storage does not hold the whole copy: ${detail}`);
  }
}
