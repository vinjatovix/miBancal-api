import { DomainException } from '../../../shared/domain/errors/index.js';

export class CopyNotFoundException extends DomainException {
  constructor(detail: string) {
    super(`There is no copy to open: ${detail}`);
  }
}
