import { createPlantId, type PlantId } from '../../../Plants/domain/PlantId.js';
import type { CultivationLogScope } from '../entities/types/CultivationLogScope.js';
import type { CultivationLogType } from '../entities/types/CultivationLogType.js';
import { identifierAt, rejectField } from './fieldChecks.js';

type SpeciesRule = 'required' | 'optional' | 'refused';

// transplant is refused on its scope before the species is read; it stays here
// so that a new type without a rule fails the type check.
const SPECIES_RULE_BY_TYPE: {
  readonly [T in CultivationLogType]: SpeciesRule;
} = {
  watering: 'refused',
  fertilization: 'refused',
  pruning: 'optional',
  harvest: 'required',
  treatment: 'refused',
  transplant: 'refused',
  recovery: 'refused',
  handover: 'refused',
  weeding: 'refused',
  mulching: 'refused',
  staking: 'refused',
  soilPreparation: 'refused',
  thinning: 'refused',
  prickingOut: 'refused',
  sowing: 'refused',
  seedlingPlanting: 'refused'
};

const ruleFor = (
  scope: CultivationLogScope,
  type: CultivationLogType
): SpeciesRule => (scope === 'bed' ? SPECIES_RULE_BY_TYPE[type] : 'refused');

const refusalOf = (
  scope: CultivationLogScope,
  type: CultivationLogType
): string => {
  switch (scope) {
    case 'bed':
      return `must be absent when the type is ${type}`;
    case 'instance':
      return 'must be absent when the scope is instance: the crop gives it';
    case 'crops':
      return 'must be absent when the scope is crops: the crops give it';
  }
};

export const speciesOf = ({
  scope,
  type,
  plantId
}: {
  scope: CultivationLogScope;
  type: CultivationLogType;
  plantId: unknown;
}): PlantId | undefined => {
  const rule = ruleFor(scope, type);

  if (rule === 'refused' && plantId !== undefined) {
    return rejectField('plantId', refusalOf(scope, type));
  }
  if (rule === 'required' && plantId === undefined) {
    return rejectField(
      'plantId',
      `is required when the type is ${type} and the scope is ${scope}`
    );
  }

  return plantId === undefined
    ? undefined
    : identifierAt(createPlantId, plantId, 'plantId');
};
