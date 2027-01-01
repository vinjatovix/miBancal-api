import { parseAllowedOrigins } from '../../../../src/apps/agroApi/config/allowedOrigins.js';

describe('allowed origins', () => {
  it('should read each origin of the list without spaces or empty entries', () => {
    expect(
      parseAllowedOrigins('https://a.example, https://b.example,')
    ).toEqual(['https://a.example', 'https://b.example']);
  });

  it('should read no origin from an empty configuration', () => {
    expect(parseAllowedOrigins('')).toEqual([]);
  });
});
