import { InvalidArgumentException } from '../../../../src/Contexts/shared/domain/errors/index.js';
import { requireOneOf } from '../../../../src/shared/domain/utils/requireOneOf.js';
import { invalidArgumentErrorsOf } from '../../../Contexts/shared/fixtures/invalidArgumentErrorsOf.js';

const SEASONS = ['spring', 'summer', 'autumn'] as const;

describe('requireOneOf', () => {
  it.each(SEASONS)('should accept the allowed value %s', (season) => {
    expect(requireOneOf(SEASONS, season, 'season')).toBe(season);
  });

  it.each([
    ['an unknown word', 'winter'],
    ['a different letter case', 'Summer'],
    ['surrounding spaces', ' spring'],
    ['an empty text', '']
  ])('should reject %s', (_, value) => {
    expect(() => requireOneOf(SEASONS, value, 'season')).toThrow(
      InvalidArgumentException
    );
  });

  it('should name the field and list the allowed values in the error', () => {
    const errors = invalidArgumentErrorsOf(() =>
      requireOneOf(SEASONS, 'winter', 'season')
    );

    expect(Object.keys(errors)).toEqual(['season']);
    for (const season of SEASONS) {
      expect(errors['season']).toContain(season);
    }
  });
});
