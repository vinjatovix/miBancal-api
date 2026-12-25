import { DomainException } from '../../../shared/domain/errors/index.js';

export class UnsupportedCollectionException extends DomainException {
  constructor(collection: string, type: string) {
    super(`${collection} cannot be copied because its type is ${type}`);
  }
}
