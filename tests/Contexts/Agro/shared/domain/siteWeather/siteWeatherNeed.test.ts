import { mergeSiteWeatherNeeds } from '../../../../../../src/Contexts/Agro/shared/domain/siteWeather/index.js';
import { day } from './SiteWeatherMother.js';

describe('mergeSiteWeatherNeeds', () => {
  const madrid = { latitude: 40.4, longitude: -3.7 };
  const corunna = { latitude: 43.3, longitude: -8.4 };

  const need = (siteId: string, pastFrom?: string, coordinates = madrid) => ({
    siteId,
    coordinates,
    ...(pastFrom !== undefined && { pastFrom: day(pastFrom) })
  });

  const mergedDaysOf = (...needs: ReturnType<typeof need>[]) =>
    mergeSiteWeatherNeeds(needs).map(({ siteId, pastFrom }) => ({
      siteId,
      pastFrom: pastFrom?.toString()
    }));

  it('keeps one need per site with the earliest past day asked for', () => {
    expect(
      mergedDaysOf(
        need('a', '2026-05-10'),
        need('b', '2026-06-01', corunna),
        need('a', '2026-03-25'),
        need('a', '2026-04-01')
      )
    ).toEqual([
      { siteId: 'a', pastFrom: '2026-03-25' },
      { siteId: 'b', pastFrom: '2026-06-01' }
    ]);
  });

  it.each([
    ['before', [need('a'), need('a', '2026-03-25')]],
    ['after', [need('a', '2026-03-25'), need('a')]]
  ])(
    'keeps the past day when a need without one comes %s it',
    (_order, needs) => {
      expect(mergedDaysOf(...needs)).toEqual([
        { siteId: 'a', pastFrom: '2026-03-25' }
      ]);
    }
  );

  it('asks for no past day when no need names one', () => {
    expect(mergeSiteWeatherNeeds([need('a'), need('a')])).toStrictEqual([
      { siteId: 'a', coordinates: madrid }
    ]);
  });

  it('answers no need for no need', () => {
    expect(mergeSiteWeatherNeeds([])).toEqual([]);
  });
});
