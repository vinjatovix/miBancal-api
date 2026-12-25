import { DomainException } from '../../../shared/domain/errors/index.js';

export class InvalidCopyKeyException extends DomainException {
  constructor() {
    super('The key file must hold one private key, AGE-SECRET-KEY-…');
  }
}
