import path from 'node:path';
import httpStatus from 'http-status';
import { assertResponseMatchesOpenApi } from 'pure-openapi-assert';

const OPEN_API_SPEC_PATH = path.resolve(
  process.cwd(),
  'src/apps/agroApi/openapi/openapi.yaml'
);

type PlantOperation = {
  path: string;
  method: 'GET' | 'POST';
  status: number;
};

const assertMatchesPlantContract = async (
  operation: PlantOperation,
  plant: unknown
): Promise<void> => {
  const sentBody = JSON.stringify(plant);

  await assertResponseMatchesOpenApi({
    specPath: OPEN_API_SPEC_PATH,
    ...operation,
    body: JSON.parse(sentBody),
    headers: { 'content-type': 'application/json', etag: '"0"' }
  });
};

export const assertMatchesCreatedPlantContract = (
  plant: unknown
): Promise<void> =>
  assertMatchesPlantContract(
    { path: '/api/v1/plants', method: 'POST', status: httpStatus.CREATED },
    plant
  );

export const assertMatchesReadPlantContract = (plant: unknown): Promise<void> =>
  assertMatchesPlantContract(
    { path: '/api/v1/plants/{id}', method: 'GET', status: httpStatus.OK },
    plant
  );
