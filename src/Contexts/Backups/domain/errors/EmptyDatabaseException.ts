import { DomainException } from '../../../shared/domain/errors/index.js';

export class EmptyDatabaseException extends DomainException {
  constructor(collection: string) {
    super(`The database has no documents in ${collection}`);
  }
}
