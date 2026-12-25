import { DomainException } from '../../../shared/domain/errors/index.js';

export class InvalidCopyPackageException extends DomainException {
  constructor(detail: string) {
    super(`The content of the copy is not valid: ${detail}`);
  }
}
