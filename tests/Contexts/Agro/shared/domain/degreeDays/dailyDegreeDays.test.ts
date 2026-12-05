import { dailyDegreeDays } from '../../../../../../src/Contexts/Agro/shared/domain/degreeDays/index.js';
import { PlantThermalBuilder } from '../../../Plants/domain/mothers/PlantThermalBuilder.js';
import { temperatures } from '../siteWeather/SiteWeatherMother.js';

describe('dailyDegreeDays', () => {
  const withCutoff = PlantThermalBuilder.tomato()
    .withBaseTemperature(10)
    .withUpperCutoff(30)
    .build();
  const withoutCutoff = PlantThermalBuilder.tomato()
    .withBaseTemperature(10)
    .withoutUpperCutoff()
    .build();

  it('raises the minimum to the base and limits the maximum to the cut-off', () => {
    expect(dailyDegreeDays(temperatures(8, 34), withCutoff)).toBe(10);
  });

  it('adds nothing, never a negative value, when the maximum is below the base', () => {
    expect(dailyDegreeDays(temperatures(2, 8), withCutoff)).toBe(0);
  });

  it('only raises to the base when the plant has no cut-off', () => {
    expect(dailyDegreeDays(temperatures(12, 36), withoutCutoff)).toBe(14);
  });

  it('adds the cut-off minus the base when both values are above the cut-off', () => {
    expect(dailyDegreeDays(temperatures(32, 35), withCutoff)).toBe(20);
  });

  it('averages a day between the base and the cut-off', () => {
    expect(dailyDegreeDays(temperatures(14, 26), withCutoff)).toBe(10);
  });
});
