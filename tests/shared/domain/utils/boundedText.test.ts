import { boundedText } from '../../../../src/shared/domain/utils/boundedText.js';
import { invalidArgumentErrorsOf } from '../../../Contexts/shared/fixtures/invalidArgumentErrorsOf.js';

const MAX_LENGTH = 5;

describe('boundedText', () => {
  it('trims the text', () => {
    expect(boundedText('  kelp ', 'name', MAX_LENGTH)).toBe('kelp');
  });

  it.each([1, MAX_LENGTH])('accepts a text of %i characters', (length) => {
    const text = 'a'.repeat(length);

    expect(boundedText(text, 'name', MAX_LENGTH)).toBe(text);
  });

  it.each([
    ['an empty text', ''],
    ['a blank text', ' \t\n'],
    ['a text over the limit', 'a'.repeat(MAX_LENGTH + 1)]
  ])('refuses %s, naming the field', (_label, text) => {
    const errors = invalidArgumentErrorsOf(() =>
      boundedText(text, 'name', MAX_LENGTH)
    );

    expect(Object.keys(errors)).toEqual(['name']);
  });
});
