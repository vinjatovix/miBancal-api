export type AnomalyAlertCounts = {
  readonly now: number;
  readonly soon: number;
};

export const NO_ALERTS: AnomalyAlertCounts = { now: 0, soon: 0 };

export const addAlertCounts = (
  a: AnomalyAlertCounts,
  b: AnomalyAlertCounts
): AnomalyAlertCounts => ({ now: a.now + b.now, soon: a.soon + b.soon });
