import { DomainException } from '../../../shared/domain/errors/index.js';

export class TargetNotEmptyException extends DomainException {
  constructor() {
    super(
      'The target database already has collections, so nothing was written'
    );
  }
}
