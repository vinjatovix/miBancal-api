import { meanTemperatureBandOf } from '../../../../../../src/Contexts/Agro/Anomalies/domain/weatherRisk/meanTemperatureBand.js';
import { riskSeasonRejection } from '../../../../../../src/Contexts/Agro/Anomalies/domain/weatherRisk/weatherRiskRejection.js';
import { invalidArgumentErrorsOf } from '../../../../shared/fixtures/invalidArgumentErrorsOf.js';

const bandOf =
  (min: number, max: number): (() => unknown) =>
  () =>
    meanTemperatureBandOf({ min, max }, riskSeasonRejection);

const refused = (min: number, max: number): string[] =>
  Object.keys(invalidArgumentErrorsOf(bandOf(min, max)));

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
});
