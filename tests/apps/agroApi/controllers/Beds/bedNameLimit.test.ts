import { REQUEST_LIMITS } from '../../../../../src/apps/agroApi/shared/requestSchemas.js';
import { BED_NAME_MAX_LENGTH } from '../../../../../src/Contexts/Agro/Beds/domain/BedName.js';

describe('BedName limit', () => {
  it('matches the short text transport request limit', () => {
    expect(BED_NAME_MAX_LENGTH).toBe(REQUEST_LIMITS.shortText);
  });
});
