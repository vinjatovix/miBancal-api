import { outlookPastFrom } from '../../../../../../src/Contexts/Agro/Anomalies/domain/outlook/index.js';
import type { Hemisphere } from '../../../../../../src/Contexts/Agro/Locations/domain/entities/types/Hemisphere.js';
import { PestEmergenceViewMother } from '../emergence/PestEmergenceViewMother.js';
import { WeatherRiskViewMother } from '../weatherRisk/WeatherRiskViewMother.js';

describe('outlookPastFrom', () => {
  const now = new Date('2026-06-21T12:00:00.000Z');

  const countedFrom = (month: number, dayOfMonth: number, slug: string) =>
    PestEmergenceViewMother.withModel(
      { countFrom: { month, day: dayOfMonth } },
      { slug }
    );

  const oneSheet = [WeatherRiskViewMother.pest({ slug: 'sheet' })];

  const pastFromOf = ({
    pests = [],
    weatherRisks = [],
    hemisphere = 'north',
    at = now
  }: {
    pests?: ReturnType<typeof countedFrom>[];
    weatherRisks?: typeof oneSheet;
    hemisphere?: Hemisphere;
    at?: Date;
  }): string | undefined =>
    outlookPastFrom({ pests, weatherRisks, hemisphere, now: at })?.toString();

  it('starts the seven days shown before yesterday when only weather-risk sheets exist', () => {
    expect(pastFromOf({ weatherRisks: oneSheet })).toBe('2026-06-13');
  });

  it('starts at the earliest count-from day of the season of yesterday', () => {
    expect(
      pastFromOf({
        pests: [countedFrom(3, 1, 'later'), countedFrom(2, 1, 'earlier')]
      })
    ).toBe('2026-02-01');
  });

  it.each([
    [
      'a count-from day earlier than the weather risks need',
      2,
      1,
      '2026-02-01'
    ],
    ['a count-from day later than the weather risks need', 6, 20, '2026-06-13']
  ])('takes the earlier day with %s', (_case, month, dayOfMonth, expected) => {
    expect(
      pastFromOf({
        pests: [countedFrom(month, dayOfMonth, 'pest')],
        weatherRisks: oneSheet
      })
    ).toBe(expected);
  });

  it.each([
    ['2027-01-01T00:30:00.000Z', '2026-01-01'],
    ['2027-01-02T00:30:00.000Z', '2027-01-01']
  ])(
    'covers the earliest season any site can be in at %s',
    (instant, expected) => {
      expect(
        pastFromOf({
          pests: [countedFrom(1, 1, 'pest')],
          at: new Date(instant)
        })
      ).toBe(expected);
    }
  );

  it('asks for no past day when no pest has a model and no sheet has conditions', () => {
    expect(pastFromOf({})).toBeUndefined();
  });

  it('shifts the count-from months of a southern site into its July season', () => {
    expect(
      pastFromOf({
        pests: [countedFrom(1, 1, 'pest-1'), countedFrom(3, 1, 'pest-3')],
        hemisphere: 'south',
        at: new Date('2026-07-10T12:00:00.000Z')
      })
    ).toBe('2026-07-01');
  });
});
