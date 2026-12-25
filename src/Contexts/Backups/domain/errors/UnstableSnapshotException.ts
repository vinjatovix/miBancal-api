import { DomainException } from '../../../shared/domain/errors/index.js';

export class UnstableSnapshotException extends DomainException {
  constructor(attempts: number) {
    super(
      `The collections or indexes changed during each of the ${attempts} attempts to read them`
    );
  }
}
