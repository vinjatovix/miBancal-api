import { parseDurationMs } from '../../../../src/shared/infrastructure/config/parseDurationMs.js';

const VARIABLE = 'JWT_DEFAULT_DURATION';

describe('parseDurationMs', () => {
  it.each([
    ['30s', 30_000],
    ['15m', 900_000],
    ['2h', 7_200_000],
    ['7d', 604_800_000]
  ])('reads %s as %d milliseconds', (value, expected) => {
    expect(parseDurationMs(VARIABLE, value)).toBe(expected);
  });

  it.each(['0h', '-1h', '2', '2 hours', '1.5h', '2w', '', ' 2h', '2H'])(
    'refuses "%s", naming the variable',
    (value) => {
      expect(() => parseDurationMs(VARIABLE, value)).toThrow(VARIABLE);
    }
  );
});
