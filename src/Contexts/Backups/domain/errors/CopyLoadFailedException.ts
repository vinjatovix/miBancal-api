import { DomainException } from '../../../shared/domain/errors/index.js';

/** Holds no cause: the text of the driver can hold a value, such as an email. */
export class CopyLoadFailedException extends DomainException {
  constructor(collection: string, detail: string) {
    super(
      `The load stopped at ${collection}: ${detail}. The target database is incomplete: empty it by hand before another load`
    );
  }
}
