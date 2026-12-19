import { speciesOf } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/value-objects/loggedSpecies.js';
import { randomPlantId } from '../../../../../../src/Contexts/Agro/Plants/domain/PlantId.js';
import { invalidArgumentErrorsOf } from '../../../../shared/fixtures/invalidArgumentErrorsOf.js';
import {
  CultivationLogEntryMother,
  type EntryKind
} from '../mothers/CultivationLogEntryMother.js';

const BED_TYPES_THAT_NAME_A_SPECIES = ['harvest', 'pruning'];

const kindsWhere = (
  matches: (kind: EntryKind) => boolean
): readonly EntryKind[] => CultivationLogEntryMother.KINDS.filter(matches);

const kindsThatNameASpecies = kindsWhere(
  ({ scope, type }) =>
    scope === 'bed' && BED_TYPES_THAT_NAME_A_SPECIES.includes(type)
);
const kindsThatRefuseASpecies = kindsWhere(
  ({ scope, type }) =>
    scope === 'instance' || !BED_TYPES_THAT_NAME_A_SPECIES.includes(type)
);
const kindsThatMayGoWithoutASpecies = kindsWhere(
  ({ scope, type }) => scope === 'instance' || type !== 'harvest'
);

const refusedFieldsOf = (kind: EntryKind, plantId: unknown): string[] =>
  Object.keys(invalidArgumentErrorsOf(() => speciesOf({ ...kind, plantId })));

describe('speciesOf', () => {
  it.each(kindsThatNameASpecies)(
    'keeps the plant named by a $type with scope $scope',
    (kind) => {
      const plantId = randomPlantId();

      expect(speciesOf({ ...kind, plantId })).toBe(plantId);
    }
  );

  it('refuses a harvest with scope bed that names no plant', () => {
    expect(
      refusedFieldsOf({ type: 'harvest', scope: 'bed' }, undefined)
    ).toEqual(['plantId']);
  });

  it.each(kindsThatMayGoWithoutASpecies)(
    'holds no species for a $type with scope $scope that names no plant',
    (kind) => {
      expect(speciesOf({ ...kind, plantId: undefined })).toBeUndefined();
    }
  );

  it.each(kindsThatRefuseASpecies)(
    'refuses a $type with scope $scope that names a plant',
    (kind) => {
      expect(refusedFieldsOf(kind, randomPlantId())).toEqual(['plantId']);
    }
  );

  it.each(kindsThatRefuseASpecies)(
    'counts null as a named plant for a $type with scope $scope',
    (kind) => {
      expect(refusedFieldsOf(kind, null)).toEqual(['plantId']);
    }
  );

  it.each(
    kindsThatNameASpecies.flatMap((kind) =>
      [null, 42, 'north-bed'].map((plantId) => ({ ...kind, plantId }))
    )
  )(
    'refuses a $type with scope $scope whose plant is $plantId',
    ({ plantId, ...kind }) => {
      expect(refusedFieldsOf(kind, plantId)).toEqual(['plantId']);
    }
  );
});
