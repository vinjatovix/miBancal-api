import { REDACTED } from '../../../../../src/Contexts/shared/plugins/masking/fieldRules.js';
import { maskText } from '../../../../../src/Contexts/shared/plugins/masking/maskText.js';

describe('text rules', () => {
  it('hides an email quoted by a duplicate key error', () => {
    expect(maskText('dup key: { email: "ana@example.com" }')).toBe(
      `dup key: { email: "${REDACTED}" }`
    );
  });

  it.each([
    'ana%40example.com',
    'ana.lópez+garden@correo.example.co.uk',
    'ana_1@example.io'
  ])('hides the email %s', (email) => {
    expect(maskText(`sent to ${email} today`)).toBe(
      `sent to ${REDACTED} today`
    );
  });

  it('hides a JWT', () => {
    expect(maskText('Bearer eyJhbGci.eyJzdWIi.c2ln')).toBe(
      `Bearer ${REDACTED}`
    );
  });

  it('hides the value of a token query parameter only', () => {
    expect(maskText('/activate?token=abc123&lang=es')).toBe(
      `/activate?token=${REDACTED}&lang=es`
    );
  });

  it.each(['activate', 'reset-password'])(
    'hides the token in the fragment of an %s link',
    (page) => {
      expect(maskText(`https://app.example/${page}#token=abc123`)).toBe(
        `https://app.example/${page}#token=${REDACTED}`
      );
    }
  );

  it('hides the value of any query parameter ending in token', () => {
    expect(maskText('/reset?lang=es&resetToken=abc')).toBe(
      `/reset?lang=es&resetToken=${REDACTED}`
    );
  });

  it.each([
    'request qs-1 on /api/v1/beds/:id',
    'at file:///app/node_modules/pkg@1.2.3/index.js:4:11',
    'the tokens=3 counter'
  ])('leaves "%s" unchanged', (text) => {
    expect(maskText(text)).toBe(text);
  });
});
