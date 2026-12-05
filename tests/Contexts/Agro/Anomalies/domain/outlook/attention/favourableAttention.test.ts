import type {
  FavourableStretch,
  StretchTiming
} from '../../../../../../../src/Contexts/Agro/Anomalies/domain/favourableConditions/index.js';
import {
  type Attention,
  favourableAttention
} from '../../../../../../../src/Contexts/Agro/Anomalies/domain/outlook/index.js';
import { date } from './EmergenceWindowMother.js';

const stretch = (timing: StretchTiming): FavourableStretch => ({
  firstDay: date('2026-05-08'),
  requirementMetOn: date('2026-05-09'),
  lastDay: date('2026-05-11'),
  timing
});

describe('favourable-conditions attention', () => {
  it.each<[StretchTiming, Attention]>([
    ['underWay', 'now'],
    ['expected', 'soon'],
    ['ended', 'watch']
  ])('is %s → %s', (timing, attention) => {
    expect(favourableAttention([stretch(timing)])).toBe(attention);
  });

  it('takes the most urgent stretch', () => {
    expect(favourableAttention([stretch('ended'), stretch('expected')])).toBe(
      'soon'
    );
  });

  it('is none without stretches', () => {
    expect(favourableAttention([])).toBe('none');
  });
});
