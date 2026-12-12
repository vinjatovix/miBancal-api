import {
  createSeedLotId,
  randomSeedLotId
} from '../../../../../src/Contexts/Agro/SeedLots/domain/SeedLotId.js';
import { InvalidArgumentException } from '../../../../../src/Contexts/shared/domain/errors/InvalidArgumentException.js';
import { random } from '../../../shared/fixtures/random.js';

describe('SeedLotId', () => {
  it.each([
    ['legacy UUIDv4', random.legacyUuid()],
    ['UUIDv7', random.uuid()]
  ])('should accept a %s', (_description, value) => {
    expect(createSeedLotId(value)).toBe(value);
  });

  it('should refuse a value that is not a UUID', () => {
    expect(() => createSeedLotId('not-a-uuid')).toThrow(
      InvalidArgumentException
    );
  });

  it('should generate random ids in UUIDv7 format', () => {
    expect(randomSeedLotId()).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    );
  });
});
