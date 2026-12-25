import { DomainException } from '../../../shared/domain/errors/index.js';

export class InvalidRecordCountsException extends DomainException {
  constructor(recordKind: string) {
    super(`The count of ${recordKind} is not an integer of 0 or more`);
  }
}
