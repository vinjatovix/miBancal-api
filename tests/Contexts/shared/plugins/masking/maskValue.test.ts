import { REDACTED } from '../../../../../src/Contexts/shared/plugins/masking/fieldRules.js';
import {
  CIRCULAR,
  maskArguments,
  maskAttributes,
  maskField,
  maskRecord,
  maskValue,
  UNMASKABLE
} from '../../../../../src/Contexts/shared/plugins/masking/maskValue.js';
import { deepFreeze, seeded } from './__fixtures__/seededValues.js';

const masked = (value: unknown): Record<string, unknown> =>
  maskValue(value) as Record<string, unknown>;

describe('masking a value', () => {
  it('masks sensitive names at any depth, lists included', () => {
    const input = deepFreeze({
      user: { email: seeded.email, id: 'u-1' },
      sessions: [{ accessToken: seeded.secret }]
    });

    expect(masked(input)).toEqual({
      user: { email: REDACTED, id: 'u-1' },
      sessions: [{ accessToken: REDACTED }]
    });
  });

  it('replaces a whole sensitive object or list', () => {
    const input = deepFreeze({
      position: { x: 1, y: 2 },
      coordinates: [seeded.latitude, seeded.longitude]
    });

    expect(masked(input)).toEqual({
      position: REDACTED,
      coordinates: REDACTED
    });
  });

  it('keeps undefined and the exception names', () => {
    const input = deepFreeze({
      password: undefined,
      resumeToken: { _data: '8265' },
      emailValidated: true
    });

    expect(masked(input)).toEqual({
      password: undefined,
      resumeToken: { _data: '8265' },
      emailValidated: true
    });
  });

  it('keeps the full client address and truncates a text cell, not a cell count', () => {
    const input = deepFreeze({
      'client.address': '203.0.113.7',
      cell: 'u33dc0',
      cells: 123456
    });

    expect(masked(input)).toEqual({
      'client.address': '203.0.113.7',
      cell: 'u33dc',
      cells: 123456
    });
  });

  it('applies the text rules to every text leaf', () => {
    const input = deepFreeze({ detail: [`duplicate ${seeded.email}`] });

    expect(masked(input)).toEqual({ detail: [`duplicate ${REDACTED}`] });
  });

  it('follows the JSON form of a value that has one', () => {
    const at = new Date('2026-12-14T10:00:00.000Z');

    expect(masked({ at })).toEqual({ at: at.toISOString() });
  });

  it('marks a self reference and masks a repeated sibling twice', () => {
    const shared = { email: seeded.email };
    const input: Record<string, unknown> = { first: shared, second: shared };
    input.self = input;

    expect(masked(input)).toEqual({
      first: { email: REDACTED },
      second: { email: REDACTED },
      self: CIRCULAR
    });
  });

  describe('an error', () => {
    const buildError = (): TypeError =>
      Object.assign(
        new TypeError(`no user ${seeded.email}`, {
          cause: new Error(`bad ${seeded.jwt}`)
        }),
        { code: 11_000, keyValue: { email: seeded.email } }
      );

    it('becomes a masked copy of the same class with its name and code', () => {
      const original = buildError();

      const copy = maskValue(original) as TypeError & { code: number };

      expect(copy).not.toBe(original);
      expect(copy).toBeInstanceOf(TypeError);
      expect(copy.name).toBe('TypeError');
      expect(copy.code).toBe(11_000);
      expect(copy).not.toHaveProperty('keyValue');
    });

    it('masks the message, the stack and the cause', () => {
      const copy = maskValue(buildError()) as Error & { cause: Error };

      expect(copy.message).toBe(`no user ${REDACTED}`);
      expect(copy.stack).not.toContain(seeded.email);
      expect(copy.cause.message).toBe(`bad ${REDACTED}`);
    });

    it('leaves the original error as it was', () => {
      const original = buildError();

      maskValue(original);

      expect(original.message).toContain(seeded.email);
    });
  });

  it('keeps the masked reasons of an aggregate error', () => {
    const copy = maskValue(
      new AggregateError(
        [new TypeError(`no user ${seeded.email}`)],
        'every attempt failed'
      )
    ) as AggregateError;

    expect(copy.errors).toEqual([
      expect.objectContaining({ message: `no user ${REDACTED}` })
    ]);
  });

  describe('a value that cannot be read', () => {
    const hostile = {
      toJSON: (): never => {
        throw new TypeError(seeded.secret);
      }
    };

    it('is refused, so that the caller can withhold it', () => {
      expect(() => maskValue(hostile)).toThrow(TypeError);
    });

    it('is withheld alone from an argument list', () => {
      expect(maskArguments(['kept', hostile])).toEqual(['kept', UNMASKABLE]);
    });

    it('is withheld as a record', () => {
      expect(maskRecord({ hostile })).toEqual({ message: UNMASKABLE });
    });
  });

  it('masks one named field', () => {
    expect(maskField('authorization', seeded.secret)).toBe(REDACTED);
    expect(maskField('http.route', '/api/v1/beds')).toBe('/api/v1/beds');
  });

  it('masks span attributes, string lists included', () => {
    const attributes = deepFreeze({
      'enduser.email': seeded.email,
      'app.recipients': [seeded.email, 'nobody'],
      'http.response.status_code': 200
    });

    expect(maskAttributes(attributes)).toEqual({
      'enduser.email': REDACTED,
      'app.recipients': [REDACTED, 'nobody'],
      'http.response.status_code': 200
    });
  });

  it('masks each item of an argument list', () => {
    expect(
      maskArguments([`for ${seeded.email}`, { password: seeded.secret }])
    ).toEqual([`for ${REDACTED}`, { password: REDACTED }]);
  });
});
