import { DomainException } from '../../../shared/domain/errors/index.js';

export class CopyNotDecryptedException extends DomainException {
  constructor() {
    super(
      'The copy cannot be opened: it is cut or altered, or it was made for another key'
    );
  }
}
