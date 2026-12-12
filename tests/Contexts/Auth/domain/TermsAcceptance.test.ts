import { TermsAcceptance } from '../../../../src/Contexts/Auth/domain/value-objects/index.js';
import { InvalidArgumentException } from '../../../../src/Contexts/shared/domain/errors/index.js';
import {
  CURRENT_TERMS_VERSION,
  TermsAcceptanceMother
} from './mothers/TermsAcceptanceMother.js';

const ACCEPTED_AT = new Date('2026-12-09T10:00:00.000Z');

describe('TermsAcceptance', () => {
  it('should hold the accepted version and the acceptance time', () => {
    const acceptance = new TermsAcceptance({
      version: CURRENT_TERMS_VERSION,
      acceptedAt: ACCEPTED_AT
    });

    expect(acceptance.toPrimitives()).toEqual({
      version: CURRENT_TERMS_VERSION,
      acceptedAt: ACCEPTED_AT
    });
  });

  it('should round-trip through its primitives', () => {
    const primitives = TermsAcceptanceMother.at(ACCEPTED_AT).toPrimitives();

    expect(TermsAcceptance.fromPrimitives(primitives).toPrimitives()).toEqual(
      primitives
    );
  });

  it.each([[' 2026-12-01 '], ['2026-12-01-A']])(
    'should keep the version %p exactly as given',
    (version) => {
      expect(
        TermsAcceptanceMother.at(ACCEPTED_AT, version).toPrimitives().version
      ).toBe(version);
    }
  );

  it('should refuse an empty version', () => {
    expect(() => TermsAcceptanceMother.at(ACCEPTED_AT, '')).toThrow(
      InvalidArgumentException
    );
  });

  it('should refuse an invalid acceptance date', () => {
    expect(() => TermsAcceptanceMother.at(new Date('x'))).toThrow(
      InvalidArgumentException
    );
  });
});
