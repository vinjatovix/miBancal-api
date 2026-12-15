import {
  type Attention,
  mostUrgent
} from '../../../../../../../src/Contexts/Agro/Anomalies/domain/outlook/index.js';

describe('attention', () => {
  it('is none without levels', () => {
    expect(mostUrgent([])).toBe('none');
  });

  it.each<[Attention[], Attention]>([
    [['none', 'watch', 'soon', 'now'], 'now'],
    [['watch', 'soon', 'none'], 'soon'],
    [['none', 'watch'], 'watch'],
    [['none', 'none'], 'none']
  ])('picks the most urgent of %p whatever the order', (levels, expected) => {
    expect(mostUrgent(levels)).toBe(expected);
    expect(mostUrgent([...levels].reverse())).toBe(expected);
  });
});
