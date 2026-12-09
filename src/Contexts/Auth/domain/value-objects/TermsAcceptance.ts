import { InvalidArgumentException } from '../../../shared/domain/errors/index.js';
import type { Serializable } from '../../../shared/domain/interfaces/Serializable.js';
import type { TermsAcceptancePrimitives } from './types/TermsAcceptancePrimitives.js';

export class TermsAcceptance implements Serializable<TermsAcceptancePrimitives> {
  readonly version: string;
  readonly acceptedAt: Date;

  constructor({ version, acceptedAt }: TermsAcceptancePrimitives) {
    TermsAcceptance.ensureVersion(version);
    TermsAcceptance.ensureAcceptedAt(acceptedAt);

    this.version = version;
    this.acceptedAt = new Date(acceptedAt);
  }

  static fromPrimitives(
    primitives: TermsAcceptancePrimitives
  ): TermsAcceptance {
    return new TermsAcceptance({
      version: primitives.version,
      acceptedAt: new Date(primitives.acceptedAt)
    });
  }

  toPrimitives(): TermsAcceptancePrimitives {
    return {
      version: this.version,
      acceptedAt: new Date(this.acceptedAt)
    };
  }

  private static ensureVersion(version: unknown): void {
    if (typeof version !== 'string' || version.length === 0) {
      throw new InvalidArgumentException(
        '<TermsAcceptance> version must be a non-empty string'
      );
    }
  }

  private static ensureAcceptedAt(acceptedAt: unknown): void {
    if (!(acceptedAt instanceof Date) || Number.isNaN(acceptedAt.getTime())) {
      throw new InvalidArgumentException(
        '<TermsAcceptance> acceptedAt must be a valid date'
      );
    }
  }
}
