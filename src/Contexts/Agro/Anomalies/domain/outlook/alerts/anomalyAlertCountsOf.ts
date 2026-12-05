import { type Attention, mostUrgent } from '../attention/index.js';
import type { CropRisk } from '../cropRisk/index.js';
import type { AnomalyAlertCounts } from './AnomalyAlertCounts.js';

type AlertEntry = Pick<CropRisk, 'affectedCrops' | 'attention'> & {
  readonly slug: string;
};

type AlertingOutlook = {
  readonly emergenceWindows: readonly AlertEntry[];
  readonly favourableConditions: readonly AlertEntry[];
};

const entriesWithCrops = (outlook: AlertingOutlook): readonly AlertEntry[] =>
  [...outlook.emergenceWindows, ...outlook.favourableConditions].filter(
    ({ affectedCrops }) => affectedCrops.length > 0
  );

const levelsBySlug = (
  entries: readonly AlertEntry[]
): ReadonlyMap<string, readonly Attention[]> => {
  const bySlug = new Map<string, Attention[]>();

  for (const { slug, attention } of entries) {
    bySlug.set(slug, [...(bySlug.get(slug) ?? []), attention]);
  }

  return bySlug;
};

const countAt = (levels: readonly Attention[], level: Attention): number =>
  levels.filter((current) => current === level).length;

export const anomalyAlertCountsOf = (
  outlook: AlertingOutlook
): AnomalyAlertCounts => {
  const levels = [...levelsBySlug(entriesWithCrops(outlook)).values()].map(
    mostUrgent
  );

  return { now: countAt(levels, 'now'), soon: countAt(levels, 'soon') };
};
