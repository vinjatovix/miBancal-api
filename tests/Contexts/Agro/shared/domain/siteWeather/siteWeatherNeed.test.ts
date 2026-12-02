import {
  groupSiteWeatherNeedsByCell,
  mergeSiteWeatherNeeds
} from '../../../../../../src/Contexts/Agro/shared/domain/siteWeather/index.js';
import { day } from './SiteWeatherMother.js';

const madrid = { latitude: 40.4, longitude: -3.7 };
const corunna = { latitude: 43.3, longitude: -8.4 };

const need = (siteId: string, pastFrom?: string, coordinates = madrid) => ({
  siteId,
  coordinates,
  ...(pastFrom !== undefined && { pastFrom: day(pastFrom) })
});

describe('mergeSiteWeatherNeeds', () => {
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

describe('groupSiteWeatherNeedsByCell', () => {
  const madridNearby = { latitude: 40.41, longitude: -3.71 };
  const cellOf = ({ latitude }: { latitude: number }): string =>
    latitude < 41 ? 'madrid' : 'corunna';

  const groupsOf = (...needs: ReturnType<typeof need>[]) =>
    groupSiteWeatherNeedsByCell(needs, cellOf).map(
      ({ cell, coordinates, pastFrom, siteIds }) => ({
        cell,
        coordinates,
        pastFrom: pastFrom?.toString(),
        siteIds
      })
    );

  it('reads the sites of one cell together, at the first coordinates and from the earliest past day', () => {
    expect(
      groupsOf(need('a', '2026-05-10'), need('b', '2026-03-25', madridNearby))
    ).toEqual([
      {
        cell: 'madrid',
        coordinates: madrid,
        pastFrom: '2026-03-25',
        siteIds: ['a', 'b']
      }
    ]);
  });

  it('asks for no past day in a cell where no need names one', () => {
    expect(
      groupSiteWeatherNeedsByCell(
        [need('a'), need('b', undefined, madridNearby)],
        cellOf
      )
    ).toStrictEqual([
      { cell: 'madrid', coordinates: madrid, siteIds: ['a', 'b'] }
    ]);
  });

  it('keeps one group per cell in the order the cells first appear', () => {
    expect(
      groupsOf(
        need('a', undefined, corunna),
        need('b'),
        need('c', undefined, corunna)
      ).map(({ cell, siteIds }) => ({ cell, siteIds }))
    ).toEqual([
      { cell: 'corunna', siteIds: ['a', 'c'] },
      { cell: 'madrid', siteIds: ['b'] }
    ]);
  });

  it('lists a site asked for twice once, from its earliest past day', () => {
    expect(groupsOf(need('a', '2026-05-10'), need('a', '2026-04-01'))).toEqual([
      {
        cell: 'madrid',
        coordinates: madrid,
        pastFrom: '2026-04-01',
        siteIds: ['a']
      }
    ]);
  });
});
