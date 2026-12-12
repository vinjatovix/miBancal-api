import { weatherRiskAttention } from '../../../../../../../src/Contexts/Agro/Anomalies/domain/outlook/attention/index.js';
import type {
  EventTiming,
  InfectionEvent,
  WeatherRiskDay
} from '../../../../../../../src/Contexts/Agro/Anomalies/domain/weatherRisk/index.js';
import { day } from '../../../../shared/domain/siteWeather/SiteWeatherMother.js';

const eventWith = (timing: EventTiming): InfectionEvent => ({
  firstDay: day('2026-06-10'),
  requirementMetOn: day('2026-06-11'),
  lastDay: day('2026-06-12'),
  timing
});

const dayWith = (inSeason: boolean): WeatherRiskDay => ({
  date: day('2026-06-10'),
  inSeason
});

const attentionOf = (timings: readonly EventTiming[], inSeason = false) =>
  weatherRiskAttention({
    infectionEvents: timings.map(eventWith),
    days: [dayWith(false), dayWith(inSeason)]
  });

describe('weatherRiskAttention', () => {
  it.each([
    ['underWay', 'now'],
    ['expected', 'soon'],
    ['ended', 'watch']
  ] as const)('gives an event %s the level %s', (timing, level) => {
    expect(attentionOf([timing])).toBe(level);
  });

  it('watches a sheet with a day in season and no event', () => {
    expect(attentionOf([], true)).toBe('watch');
  });

  it('has nothing to watch with no event and no day in season', () => {
    expect(attentionOf([])).toBe('none');
  });

  it('takes the most urgent level', () => {
    expect(attentionOf(['ended', 'expected', 'underWay'], true)).toBe('now');
    expect(attentionOf(['ended', 'expected'], true)).toBe('soon');
  });
});
