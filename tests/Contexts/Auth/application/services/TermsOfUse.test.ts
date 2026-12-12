import { TERMS_VERSION_NOT_CURRENT_MESSAGE } from '../../../../../src/Contexts/Auth/application/messages.js';
import { TermsOfUse } from '../../../../../src/Contexts/Auth/application/services/index.js';
import { InvalidArgumentException } from '../../../../../src/Contexts/shared/domain/errors/index.js';
import { CURRENT_TERMS_VERSION } from '../../domain/mothers/index.js';

const expectRefused = (termsOfUse: TermsOfUse, version: string): void => {
  const check = (): void => termsOfUse.ensureCurrent(version);

  expect(check).toThrow(InvalidArgumentException);
  expect(check).toThrow(TERMS_VERSION_NOT_CURRENT_MESSAGE);
};

describe('TermsOfUse', () => {
  const termsOfUse = new TermsOfUse({
    currentTermsVersion: CURRENT_TERMS_VERSION
  });

  it('should accept the current version', () => {
    expect(() => termsOfUse.ensureCurrent(CURRENT_TERMS_VERSION)).not.toThrow();
  });

  it('should refuse another version', () => {
    expectRefused(termsOfUse, '2026-06-01');
  });

  it('should refuse the current version with surrounding spaces', () => {
    expectRefused(termsOfUse, ` ${CURRENT_TERMS_VERSION} `);
  });

  it('should refuse the current version in another letter case', () => {
    const lettered = new TermsOfUse({ currentTermsVersion: 'terms-2026-12' });

    expectRefused(lettered, 'TERMS-2026-12');
  });
});
