import {
  createPlantInstanceId,
  type PlantInstanceId,
  randomPlantInstanceId
} from '../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import {
  assertValidCropSet,
  MAX_CROP_SET
} from '../../../../../src/Contexts/Agro/shared/domain/cropSet.js';
import { invalidArgumentErrorsOf } from '../../../shared/fixtures/invalidArgumentErrorsOf.js';

const crops = (count: number): PlantInstanceId[] =>
  Array.from({ length: count }, () => randomPlantInstanceId());

const refusedKeysOf = (ids: readonly PlantInstanceId[]): string[] =>
  Object.keys(invalidArgumentErrorsOf(() => assertValidCropSet(ids)));

describe('a set of crops', () => {
  it('holds up to 1000 crops', () => {
    expect(MAX_CROP_SET).toBe(1000);
  });

  it.each([1, 1000])('is valid with %i crops', (count) => {
    expect(() => assertValidCropSet(crops(count))).not.toThrow();
  });

  it.each([0, 1001])('is refused as a whole with %i crops', (count) => {
    expect(refusedKeysOf(crops(count))).toEqual(['plantInstanceIds']);
  });

  it('is refused on each repeat after the first', () => {
    const [first, second] = [randomPlantInstanceId(), randomPlantInstanceId()];

    expect(refusedKeysOf([first, second, first, second, first])).toEqual([
      'plantInstanceIds.2',
      'plantInstanceIds.3',
      'plantInstanceIds.4'
    ]);
  });

  it('is refused on a repeat that comes in another case', () => {
    const id = randomPlantInstanceId();

    expect(
      refusedKeysOf([id, createPlantInstanceId(id.toUpperCase())])
    ).toEqual(['plantInstanceIds.1']);
  });
});
