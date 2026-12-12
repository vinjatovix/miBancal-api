import {
  infectionEvents,
  type InfectionDayState,
  type WeatherRiskDay
} from '../../../../../../src/Contexts/Agro/Anomalies/domain/weatherRisk/index.js';
import { day } from '../../../shared/domain/siteWeather/SiteWeatherMother.js';

const TODAY = '2026-11-28';
const FIRST_DAY_SHOWN = '2026-11-21';

const STATES: Record<string, InfectionDayState> = {
  M: 'met',
  n: 'notMet',
  '?': 'withoutWeather'
};

const marks = (pattern: string): WeatherRiskDay[] =>
  [...pattern].map((mark, offset) => ({
    date: day(FIRST_DAY_SHOWN).addDays(offset),
    inSeason: true,
    infection: STATES[mark] ?? 'notMet'
  }));

const eventsOf = (pattern: string, consecutiveDays: number) =>
  infectionEvents(marks(pattern), consecutiveDays, day(TODAY)).map(
    ({ firstDay, requirementMetOn, lastDay, timing }) => ({
      firstDay: firstDay.toString(),
      requirementMetOn: requirementMetOn.toString(),
      lastDay: lastDay.toString(),
      timing
    })
  );

describe('infectionEvents', () => {
  it('reports an event under way that started two days ago and meets the requirement today', () => {
    expect(eventsOf('nnnnnMMMMnnn', 3)).toEqual([
      {
        firstDay: '2026-11-26',
        requirementMetOn: TODAY,
        lastDay: '2026-11-29',
        timing: 'underWay'
      }
    ]);
  });

  it('reports an expected event on forecast days only', () => {
    expect(eventsOf('nnnnnnnnnnnMMMMn', 3)).toEqual([
      {
        firstDay: '2026-12-02',
        requirementMetOn: '2026-12-04',
        lastDay: '2026-12-05',
        timing: 'expected'
      }
    ]);
  });

  it('reports an event that ended before today', () => {
    expect(eventsOf('nMMMnnnnn', 3)).toEqual([
      {
        firstDay: '2026-11-22',
        requirementMetOn: '2026-11-24',
        lastDay: '2026-11-24',
        timing: 'ended'
      }
    ]);
  });

  it('reports no event for a run shorter than required', () => {
    expect(eventsOf('nMMnnnnnMMn', 3)).toEqual([]);
  });

  it('reports every event in calendar order', () => {
    expect(
      eventsOf('MMnnnnnnMMMnMM', 2).map(({ firstDay }) => firstDay)
    ).toEqual(['2026-11-21', '2026-11-29', '2026-12-03']);
  });

  it('reports a run longer than required as one event when one day is required', () => {
    expect(eventsOf('nnMMMnnn', 1)).toEqual([
      {
        firstDay: '2026-11-23',
        requirementMetOn: '2026-11-23',
        lastDay: '2026-11-25',
        timing: 'ended'
      }
    ]);
  });

  it('reports an event starting today as under way', () => {
    expect(eventsOf('nnnnnnnMMn', 2)[0]?.timing).toBe('underWay');
  });

  it('reports an event ending yesterday as ended', () => {
    expect(eventsOf('nnnnnMMnn', 2)[0]).toEqual({
      firstDay: '2026-11-26',
      requirementMetOn: '2026-11-27',
      lastDay: '2026-11-27',
      timing: 'ended'
    });
  });

  it('reports an event started in the past that meets its requirement on a forecast day as under way', () => {
    expect(eventsOf('nnnnnnMMMMn', 4)).toEqual([
      {
        firstDay: '2026-11-27',
        requirementMetOn: '2026-11-30',
        lastDay: '2026-11-30',
        timing: 'underWay'
      }
    ]);
  });

  it('ends a run at a day not met', () => {
    expect(eventsOf('MMnMMnnn', 3)).toEqual([]);
  });

  it('ends a run at a day without weather', () => {
    expect(eventsOf('MM?MMnnn', 3)).toEqual([]);
  });

  it('cuts runs at the first and the last day shown', () => {
    expect(eventsOf('MMMnnnnnnnnnnnnnnnnnMMM', 3)).toEqual([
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
