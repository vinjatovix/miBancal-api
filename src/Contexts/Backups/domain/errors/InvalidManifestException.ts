import { DomainException } from '../../../shared/domain/errors/index.js';

export class InvalidManifestException extends DomainException {
  constructor(detail: string) {
    super(`The manifest of the copy is not valid: ${detail}`);
  }
}
