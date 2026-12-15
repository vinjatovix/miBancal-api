import { SeasonDegreeDays } from '../../../../../../src/Contexts/Agro/Anomalies/domain/emergence/index.js';
import {
  day,
  SiteWeatherMother,
  temperatures
} from '../../../shared/domain/siteWeather/SiteWeatherMother.js';

const TODAY = '2026-03-10';
const BASE_FIVE = { baseTemperature: 5 };
const TEN_A_DAY = temperatures(10, 20);

const ledger = (
  weather: SiteWeatherMother,
  from: string,
  profile: { baseTemperature: number; upperCutoff?: number } = BASE_FIVE
): SeasonDegreeDays =>
  SeasonDegreeDays.build({
    weather: weather.build(),
    profile,
    from: day(from),
    today: day(TODAY)
  });

describe('SeasonDegreeDays', () => {
  const nineDays = SiteWeatherMother.on(TODAY).withConstantPast(
    '2026-03-01',
    '2026-03-09',
    TEN_A_DAY
  );

  it('sums the completed days from the first day to yesterday', () => {
    const todayRecorded = nineDays.withConstantPast(TODAY, TODAY, TEN_A_DAY);

    expect(ledger(todayRecorded, '2026-03-01').total).toBe(90);
  });

  it('ignores the days before the first day', () => {
    expect(ledger(nineDays, '2026-03-05').total).toBe(50);
  });

  it('raises a cold minimum to the base before averaging', () => {
    const coldMorning = SiteWeatherMother.on(TODAY).withConstantPast(
      '2026-03-09',
      '2026-03-09',
      temperatures(2, 14)
    );

    expect(ledger(coldMorning, '2026-03-09').total).toBe(4.5);
  });

  it('limits a hot maximum to the cut-off', () => {
    const hot = SiteWeatherMother.on(TODAY).withConstantPast(
      '2026-03-09',
      '2026-03-09',
      temperatures(20, 40)
    );

    expect(
      ledger(hot, '2026-03-09', { baseTemperature: 5, upperCutoff: 30 }).total
    ).toBe(20);
  });

  it('adds nothing for a day without weather and counts it', () => {
    const gappy = SiteWeatherMother.on(TODAY)
      .withConstantPast('2026-03-01', '2026-03-03', TEN_A_DAY)
      .withConstantPast('2026-03-07', '2026-03-09', TEN_A_DAY);

    const built = ledger(gappy, '2026-03-01');

    expect(built.total).toBe(60);
    expect(built.daysWithoutWeather).toBe(3);
  });

  it.each([
    [30, '2026-03-03'],
    [31, '2026-03-04'],
    [90, '2026-03-09']
  ])(
    'reaches %d degree days on the first day the sum gets there',
    (target, expected) => {
      expect(ledger(nineDays, '2026-03-01').reachedOn(target)?.toString()).toBe(
        expected
      );
    }
  );

  it('has not reached a target above the total', () => {
    expect(ledger(nineDays, '2026-03-01').reachedOn(91)).toBeUndefined();
  });

  it.each([TODAY, '2026-04-01'])(
    'holds no day when counting starts on %s',
    (from) => {
      const built = ledger(nineDays, from);

      expect(built.total).toBe(0);
      expect(built.daysWithoutWeather).toBe(0);
      expect(built.reachedOn(1)).toBeUndefined();
    }
  );
});
