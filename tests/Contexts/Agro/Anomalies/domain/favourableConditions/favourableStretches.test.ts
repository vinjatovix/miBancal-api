import {
  favourableStretches,
  type DayState,
  type FavourableDay
} from '../../../../../../src/Contexts/Agro/Anomalies/domain/favourableConditions/index.js';
import { day } from '../../../shared/domain/siteWeather/SiteWeatherMother.js';

const TODAY = '2026-11-28';
const FIRST_DAY_SHOWN = '2026-11-21';

const STATES: Record<string, DayState> = {
  F: 'favourable',
  n: 'notFavourable',
  '?': 'withoutWeather'
};

const marks = (pattern: string): FavourableDay[] =>
  [...pattern].map((mark, offset) => ({
    date: day(FIRST_DAY_SHOWN).addDays(offset),
    state: STATES[mark] ?? 'notFavourable'
  }));

const stretchesOf = (pattern: string, consecutiveDays: number) =>
  favourableStretches(marks(pattern), consecutiveDays, day(TODAY)).map(
    ({ firstDay, requirementMetOn, lastDay, timing }) => ({
      firstDay: firstDay.toString(),
      requirementMetOn: requirementMetOn.toString(),
      lastDay: lastDay.toString(),
      timing
    })
  );

describe('favourableStretches', () => {
  it('reports a stretch under way that started two days ago and meets the requirement today', () => {
    expect(stretchesOf('nnnnnFFFFnnn', 3)).toEqual([
      {
        firstDay: '2026-11-26',
        requirementMetOn: TODAY,
        lastDay: '2026-11-29',
        timing: 'underWay'
      }
    ]);
  });

  it('reports an expected stretch on forecast days only', () => {
    expect(stretchesOf('nnnnnnnnnnnFFFFn', 3)).toEqual([
      {
        firstDay: '2026-12-02',
        requirementMetOn: '2026-12-04',
        lastDay: '2026-12-05',
        timing: 'expected'
      }
    ]);
  });

  it('reports a stretch that ended before today', () => {
    expect(stretchesOf('nFFFnnnnn', 3)).toEqual([
      {
        firstDay: '2026-11-22',
        requirementMetOn: '2026-11-24',
        lastDay: '2026-11-24',
        timing: 'ended'
      }
    ]);
  });

  it('reports no stretch for a run shorter than required', () => {
    expect(stretchesOf('nFFnnnnnFFn', 3)).toEqual([]);
  });

  it('reports every qualifying stretch in calendar order', () => {
    expect(
      stretchesOf('FFnnnnnnFFFnFF', 2).map(({ firstDay }) => firstDay)
    ).toEqual(['2026-11-21', '2026-11-29', '2026-12-03']);
  });

  it('reports adjacent favourable days as one stretch when one day is required', () => {
    expect(stretchesOf('nnFFFnnn', 1)).toEqual([
      {
        firstDay: '2026-11-23',
        requirementMetOn: '2026-11-23',
        lastDay: '2026-11-25',
        timing: 'ended'
      }
    ]);
  });

  it('reports a stretch starting today as under way', () => {
    expect(stretchesOf('nnnnnnnFFn', 2)[0]?.timing).toBe('underWay');
  });

  it('reports a stretch ending yesterday as ended', () => {
    expect(stretchesOf('nnnnnFFnn', 2)[0]).toEqual({
      firstDay: '2026-11-26',
      requirementMetOn: '2026-11-27',
      lastDay: '2026-11-27',
      timing: 'ended'
    });
  });

  it('reports a stretch started in the past that meets its requirement on a forecast day as under way', () => {
    expect(stretchesOf('nnnnnnFFFFn', 4)).toEqual([
      {
        firstDay: '2026-11-27',
        requirementMetOn: '2026-11-30',
        lastDay: '2026-11-30',
        timing: 'underWay'
      }
    ]);
  });

  it('ends a run at a day without weather', () => {
    expect(stretchesOf('FF?FFnnn', 3)).toEqual([]);
  });

  it('cuts runs at the first and the last day shown', () => {
    expect(stretchesOf('FFFnnnnnnnnnnnnnnnnnFFF', 3)).toEqual([
      {
        firstDay: '2026-11-21',
        requirementMetOn: '2026-11-23',
        lastDay: '2026-11-23',
        timing: 'ended'
      },
      {
        firstDay: '2026-12-11',
        requirementMetOn: '2026-12-13',
        lastDay: '2026-12-13',
        timing: 'expected'
      }
    ]);
  });
});
