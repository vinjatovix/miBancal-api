import {
  fullPlantView,
  withoutKeyAt
} from '../controllers/Plants/fixtures/plantResponses.js';
import { assertMatchesCreatedPlantContract } from './fixtures/createdPlantContract.js';

describe('slug of a full plant in the published contract', () => {
  it('accepts a created plant with its slug', async () => {
    await expect(
      assertMatchesCreatedPlantContract(fullPlantView())
    ).resolves.toBeUndefined();
  });

  it('refuses a created plant without a slug', async () => {
    await expect(
      assertMatchesCreatedPlantContract(withoutKeyAt(fullPlantView(), 'slug'))
    ).rejects.toThrow(/slug/);
  });
});
