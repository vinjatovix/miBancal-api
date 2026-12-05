import {
  EmergenceThreshold,
  type EmergenceThresholdPrimitives
} from '../../../../../../src/Contexts/Agro/Anomalies/domain/emergence/index.js';
import { invalidArgumentErrorsOf } from '../../../../shared/fixtures/invalidArgumentErrorsOf.js';
import { PestEmergenceMother } from './PestEmergenceMother.js';

const INDEX = 1;

const thresholdWith = (
  overrides: Partial<EmergenceThresholdPrimitives>
): EmergenceThresholdPrimitives => ({
  ...PestEmergenceMother.startAt(),
  ...overrides
});

const refusedPaths = (
  overrides: Partial<EmergenceThresholdPrimitives>
): string[] =>
  Object.keys(
    invalidArgumentErrorsOf(() =>
      EmergenceThreshold.fromPrimitives(thresholdWith(overrides), INDEX)
    )
  );

const storedFormOf = (
  overrides: Partial<EmergenceThresholdPrimitives>
): EmergenceThresholdPrimitives =>
  EmergenceThreshold.fromPrimitives(
    thresholdWith(overrides),
    INDEX
  ).toPrimitives();

describe('EmergenceThreshold', () => {
  it('refuses a point that is not start, peak or end', () => {
    expect(refusedPaths({ point: 'middle' as never })).toEqual([
      'emergence.thresholds.1.point'
    ]);
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])(
    'refuses %d degree days',
    (degreeDays) => {
      expect(refusedPaths({ degreeDays })).toEqual([
        'emergence.thresholds.1.degreeDays'
      ]);
    }
  );

  it.each([
    ['blank', '   '],
    ['too long', 'a'.repeat(2001)]
  ])('refuses a %s description', (_case, description) => {
    expect(refusedPaths({ description })).toEqual([
      'emergence.thresholds.1.description'
    ]);
  });

  it('trims the description', () => {
    expect(storedFormOf({ description: '  First adults  ' }).description).toBe(
      'First adults'
    );
  });

  it('keeps the approximate mark', () => {
    expect(storedFormOf({ approximate: true }).approximate).toBe(true);
  });

  it.each([{}, { approximate: false }])(
    'stores no approximate mark for %p',
    (overrides) => {
      expect(storedFormOf(overrides)).toStrictEqual({
        point: 'start',
        degreeDays: 260
      });
    }
  );
});
