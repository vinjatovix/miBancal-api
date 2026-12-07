import {
  anomalyAlertCountsOf,
  type Attention
} from '../../../../../../../src/Contexts/Agro/Anomalies/domain/outlook/index.js';
import {
  AnomalyOutlookMother,
  weatherRiskEntry,
  windowEntry
} from '../AnomalyOutlookMother.js';

describe('anomalyAlertCountsOf', () => {
  it('counts the anomalies at now and at soon that affect a crop', () => {
    const outlook = AnomalyOutlookMother.with({
      emergenceWindows: [windowEntry('a', 'now'), windowEntry('b', 'soon')],
      weatherRisks: [weatherRiskEntry('c', 'now')]
    });

    expect(anomalyAlertCountsOf(outlook)).toStrictEqual({ now: 2, soon: 1 });
  });

  it('does not count an anomaly that affects no crop', () => {
    const outlook = AnomalyOutlookMother.with({
      emergenceWindows: [windowEntry('a', 'now', 0)],
      weatherRisks: [weatherRiskEntry('b', 'soon', 0)]
    });

    expect(anomalyAlertCountsOf(outlook)).toStrictEqual({ now: 0, soon: 0 });
  });

  it.each<Attention>(['watch', 'none'])(
    'does not count an anomaly at %s even when it affects crops',
    (attention) => {
      const outlook = AnomalyOutlookMother.with({
        emergenceWindows: [windowEntry('a', attention, 2)],
        weatherRisks: [weatherRiskEntry('b', attention, 2)]
      });

      expect(anomalyAlertCountsOf(outlook)).toStrictEqual({ now: 0, soon: 0 });
    }
  );

  it('counts once an anomaly that threatens several crops', () => {
    const outlook = AnomalyOutlookMother.with({
      emergenceWindows: [windowEntry('a', 'now', 3)]
    });

    expect(anomalyAlertCountsOf(outlook)).toStrictEqual({ now: 1, soon: 0 });
  });

  it('counts an anomaly with a window and a weather risk once, at its most urgent level', () => {
    const outlook = AnomalyOutlookMother.with({
      emergenceWindows: [windowEntry('a', 'now')],
      weatherRisks: [weatherRiskEntry('a', 'soon')]
    });

    expect(anomalyAlertCountsOf(outlook)).toStrictEqual({ now: 1, soon: 0 });
  });

  it('sets the level of an anomaly only from its entries that affect a crop', () => {
    const outlook = AnomalyOutlookMother.with({
      emergenceWindows: [windowEntry('a', 'now', 0)],
      weatherRisks: [weatherRiskEntry('a', 'soon')]
    });

    expect(anomalyAlertCountsOf(outlook)).toStrictEqual({ now: 0, soon: 1 });
  });

  it('counts nothing in an empty outlook', () => {
    expect(anomalyAlertCountsOf(AnomalyOutlookMother.with({}))).toStrictEqual({
      now: 0,
      soon: 0
    });
  });
});
