import { DomainException } from '../../../shared/domain/errors/index.js';

export type CopyRunStage = 'read' | 'check' | 'pack' | 'encrypt' | 'store';

export class CopyRunFailedException extends DomainException {
  constructor(
    public readonly stage: CopyRunStage,
    public override readonly cause: unknown
  ) {
    super(`The copy failed at the stage ${stage}`);
  }
}
