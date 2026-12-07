import {
  InfectionCriteria,
  type InfectionCriteriaChanges,
  rejectBlock
} from '../weatherRisk/index.js';
import {
  assertBlockFitsCategory,
  assertStoredBlockFitsCategory,
  type CategoryScope
} from './categoryScopedBlock.js';
import type { AnomalyCategory } from './types/AnomalyCategory.js';
import type { AnomalyGuidanceChanges } from './types/AnomalyGuidanceChanges.js';
import type { AnomalyProps } from './types/AnomalyProps.js';

const INFECTION_CRITERIA_SCOPE: CategoryScope<'infectionCriteria'> = {
  field: 'infectionCriteria',
  allowedOn: ['disease'],
  notAllowedReason: 'is only allowed on diseases',
  categoryChangeReason:
    'cannot change while the anomaly has infection criteria; send `infectionCriteria: null` to remove them'
};

type WeatherRiskBlocks = Pick<AnomalyProps, 'riskSeason' | 'infectionCriteria'>;

const lacksSeason = ({
  riskSeason,
  infectionCriteria
}: WeatherRiskBlocks): boolean =>
  infectionCriteria !== undefined && riskSeason === undefined;

export const assertInfectionCriteriaFitCategory = (
  changes: AnomalyGuidanceChanges,
  stored: Pick<AnomalyProps, 'category' | 'infectionCriteria'>
): void => assertBlockFitsCategory(INFECTION_CRITERIA_SCOPE, changes, stored);

export const assertCriteriaHaveSeason = (
  changes: Pick<AnomalyGuidanceChanges, 'riskSeason'>,
  result: WeatherRiskBlocks
): void => {
  if (!lacksSeason(result)) return;
  if (changes.riskSeason === null) {
    rejectBlock(
      'riskSeason',
      'cannot be removed while infection criteria remain'
    );
  }
  rejectBlock('infectionCriteria', 'needs a risk season');
};

export const applyInfectionCriteriaChange = (
  draft: AnomalyProps,
  change: InfectionCriteriaChanges | null | undefined
): void => {
  if (change === undefined) return;
  if (change === null) {
    delete draft.infectionCriteria;
    return;
  }
  const criteria =
    draft.infectionCriteria === undefined
      ? InfectionCriteria.fromChanges(change)
      : InfectionCriteria.fromPrimitives(draft.infectionCriteria).update(
          change
        );
  draft.infectionCriteria = criteria.toPrimitives();
};

export const normalisedInfectionCriteria = (
  category: AnomalyCategory,
  blocks: WeatherRiskBlocks
): Pick<AnomalyProps, 'infectionCriteria'> => {
  const { infectionCriteria } = blocks;
  if (infectionCriteria === undefined) return {};
  assertStoredBlockFitsCategory(
    INFECTION_CRITERIA_SCOPE,
    category,
    infectionCriteria
  );
  assertCriteriaHaveSeason({}, blocks);
  return {
    infectionCriteria:
      InfectionCriteria.fromPrimitives(infectionCriteria).toPrimitives()
  };
};
