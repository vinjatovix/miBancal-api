import { TermsAcceptance } from '../../../../../src/Contexts/Auth/domain/value-objects/index.js';

export const CURRENT_TERMS_VERSION = '2026-12-01';

export class TermsAcceptanceMother {
  static at(date: Date, version = CURRENT_TERMS_VERSION): TermsAcceptance {
    return new TermsAcceptance({ version, acceptedAt: date });
  }
}
