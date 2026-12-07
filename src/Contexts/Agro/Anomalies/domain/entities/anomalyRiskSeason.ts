import { RiskSeason, type RiskSeasonChanges } from '../weatherRisk/index.js';
import {
  assertBlockFitsCategory,
  assertStoredBlockFitsCategory,
  type CategoryScope
} from './categoryScopedBlock.js';
import type { AnomalyCategory } from './types/AnomalyCategory.js';
import type { AnomalyGuidanceChanges } from './types/AnomalyGuidanceChanges.js';
import type { AnomalyProps } from './types/AnomalyProps.js';

const RISK_SEASON_SCOPE: CategoryScope<'riskSeason'> = {
  field: 'riskSeason',
  allowedOn: ['disease', 'pest'],
  notAllowedReason: 'is only allowed on diseases and pests',
  categoryChangeReason:
    'cannot change while the anomaly has a risk season; send `riskSeason: null` to remove it'
};

export const assertRiskSeasonFitsCategory = (
  changes: AnomalyGuidanceChanges,
  stored: Pick<AnomalyProps, 'category' | 'riskSeason'>
): void => assertBlockFitsCategory(RISK_SEASON_SCOPE, changes, stored);

export const applyRiskSeasonChange = (
  draft: AnomalyProps,
  change: RiskSeasonChanges | null | undefined
): void => {
  if (change === undefined) return;
  if (change === null) {
    delete draft.riskSeason;
    return;
  }
  const season =
    draft.riskSeason === undefined
      ? RiskSeason.fromChanges(change)
      : RiskSeason.fromPrimitives(draft.riskSeason).update(change);
  draft.riskSeason = season.toPrimitives();
};

export const normalisedRiskSeason = (
  category: AnomalyCategory,
  season: AnomalyProps['riskSeason']
): Pick<AnomalyProps, 'riskSeason'> => {
  if (season === undefined) return {};
  assertStoredBlockFitsCategory(RISK_SEASON_SCOPE, category, season);
  return { riskSeason: RiskSeason.fromPrimitives(season).toPrimitives() };
};
