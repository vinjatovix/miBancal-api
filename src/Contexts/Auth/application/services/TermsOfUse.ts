import { InvalidArgumentException } from '../../../shared/domain/errors/index.js';
import { TERMS_VERSION_NOT_CURRENT_MESSAGE } from '../messages.js';

export type TermsOfUseDependencies = {
  currentTermsVersion: string;
};

export class TermsOfUse {
  private readonly currentTermsVersion: string;

  constructor({ currentTermsVersion }: TermsOfUseDependencies) {
    this.currentTermsVersion = currentTermsVersion;
  }

  ensureCurrent(acceptedTermsVersion: string): void {
    if (acceptedTermsVersion !== this.currentTermsVersion) {
      throw new InvalidArgumentException(TERMS_VERSION_NOT_CURRENT_MESSAGE);
    }
  }
}
