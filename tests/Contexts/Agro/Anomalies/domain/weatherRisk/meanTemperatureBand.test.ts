import type { MeanTemperatureBandPrimitives } from '../../../../../../src/Contexts/Agro/Anomalies/domain/weatherRisk/index.js';
import {
  isWithinBand,
  meanTemperatureBandOf
} from '../../../../../../src/Contexts/Agro/Anomalies/domain/weatherRisk/meanTemperatureBand.js';
import { riskSeasonRejection } from '../../../../../../src/Contexts/Agro/Anomalies/domain/weatherRisk/weatherRiskRejection.js';
import { invalidArgumentErrorsOf } from '../../../../shared/fixtures/invalidArgumentErrorsOf.js';

const bandOf =
  (min: number, max: number): (() => unknown) =>
  () =>
    meanTemperatureBandOf({ min, max }, riskSeasonRejection);

const refused = (min: number, max: number): string[] =>
  Object.keys(invalidArgumentErrorsOf(bandOf(min, max)));

const openBandOf = (
  band: MeanTemperatureBandPrimitives
): MeanTemperatureBandPrimitives =>
  meanTemperatureBandOf(band, riskSeasonRejection);

const refusedOpen = (band: MeanTemperatureBandPrimitives): string[] =>
  Object.keys(invalidArgumentErrorsOf(() => openBandOf(band)));

describe('meanTemperatureBandOf', () => {
  it.each([
    [-5, 10],
    [10, 50],
    [-5, 50]
  ])('accepts a band from %d to %d °C, bounds included', (min, max) => {
    expect(bandOf(min, max)()).toStrictEqual({ min, max });
  });

  it.each([-5.1, Number.NaN, Number.NEGATIVE_INFINITY])(
    'refuses a minimum of %d at the minimum of the band',
    (min) => {
      expect(refused(min, 20)).toEqual(['riskSeason.meanTemperature.min']);
    }
  );

  it.each([50.1, Number.NaN, Number.POSITIVE_INFINITY])(
    'refuses a maximum of %d at the maximum of the band',
    (max) => {
      expect(refused(10, max)).toEqual(['riskSeason.meanTemperature.max']);
    }
  );

  it.each([
    [20, 20],
    [25, 20]
  ])(
    'refuses a minimum of %d that is not below a maximum of %d',
    (min, max) => {
      expect(refused(min, max)).toEqual(['riskSeason.meanTemperature.max']);
    }
  );

  it.each([[{ min: 12 }], [{ max: 30 }], [{ min: 12, max: 30 }]])(
    'keeps the band %j with only the bounds it holds',
    (band) => {
      expect(openBandOf(band)).toStrictEqual(band);
    }
  );

  it('refuses a band with no bound at the band', () => {
    expect(refusedOpen({})).toEqual(['riskSeason.meanTemperature']);
  });

  it('refuses a lone minimum out of bounds at the minimum', () => {
    expect(refusedOpen({ min: 60 })).toEqual([
      'riskSeason.meanTemperature.min'
    ]);
  });

  it('refuses a lone maximum out of bounds at the maximum', () => {
    expect(refusedOpen({ max: -6 })).toEqual([
      'riskSeason.meanTemperature.max'
    ]);
  });
});

describe('isWithinBand', () => {
  it.each([
    [{ min: 12.8 }, 12.8, true],
    [{ min: 12.8 }, 40, true],
    [{ min: 12.8 }, 12.7, false],
    [{ max: 20 }, 20, true],
    [{ max: 20 }, -5, true],
    [{ max: 20 }, 20.1, false],
    [{ min: 10, max: 20 }, 10, true],
    [{ min: 10, max: 20 }, 20, true],
    [{ min: 10, max: 20 }, 9.9, false],
    [{ min: 10, max: 20 }, 20.1, false]
  ])('judges a band %j holding %d °C as %s', (band, mean, expected) => {
    expect(isWithinBand(mean, band)).toBe(expected);
  });
});
