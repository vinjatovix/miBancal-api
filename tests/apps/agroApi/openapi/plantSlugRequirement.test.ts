import path from 'node:path';
import httpStatus from 'http-status';
import { assertResponseMatchesOpenApi } from 'pure-openapi-assert';

import {
  fullPlantView,
  withoutKeyAt
} from '../controllers/Plants/fixtures/plantResponses.js';

const OPEN_API_SPEC_PATH = path.resolve(
  process.cwd(),
  'src/apps/agroApi/openapi/openapi.yaml'
);

const assertMatchesCreatedPlantContract = async (
  plant: unknown
): Promise<void> => {
  const sentBody = JSON.stringify(plant);

  await assertResponseMatchesOpenApi({
    specPath: OPEN_API_SPEC_PATH,
    path: '/api/v1/plants',
    method: 'POST',
    status: httpStatus.CREATED,
    body: JSON.parse(sentBody),
    headers: { 'content-type': 'application/json', etag: '"0"' }
  });
};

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
