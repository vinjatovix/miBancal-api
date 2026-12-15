import { createHoleId } from '../../../../../src/Contexts/Agro/PlantInstances/domain/HoleId.js';
import { invalidArgumentErrorsOf } from '../../../shared/fixtures/invalidArgumentErrorsOf.js';
import { random } from '../../../shared/fixtures/random.js';

describe('HoleId', () => {
  it('should accept a UUID made by the client', () => {
    const value = random.uuid();

    expect(createHoleId(value)).toBe(value);
  });

  it('should store the UUID in lower case', () => {
    const value = random.uuid();

    expect(createHoleId(value.toUpperCase())).toBe(value);
  });

  it('should refuse a value that is not a UUID on the hole field', () => {
    const errors = invalidArgumentErrorsOf(() => createHoleId('hole-1'));

    expect(errors).toHaveProperty('holeId');
  });
});
