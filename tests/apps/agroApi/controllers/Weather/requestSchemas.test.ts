import httpStatus from 'http-status';

import {
  getWeatherForecastRequest,
  getWeatherHistoryRequest
} from '../../../../../src/apps/agroApi/controllers/Weather/requestSchemas.js';
import { getValidatedRequest } from '../../../../../src/apps/agroApi/middlewares/validateRequest.js';
import { HttpError } from '../../../../../src/shared/errors/index.js';
import {
  buildRequest,
  buildResponse,
  runWithValidation
} from '../../shared/fixtures/httpFakes.js';

type WeatherRequest =
  typeof getWeatherForecastRequest | typeof getWeatherHistoryRequest;

const COORDINATES = { latitude: '40.4168', longitude: '-3.7038' };

const parseVariables = async (
  schemas: WeatherRequest,
  variables?: string | string[]
): Promise<string[]> => {
  const { res } = buildResponse();
  const query =
    variables === undefined ? COORDINATES : { ...COORDINATES, variables };
  const error = await runWithValidation(schemas, buildRequest({ query }), res);

  expect(error).toBeUndefined();

  return [...getValidatedRequest(res, schemas).query.variables];
};

const errorsOf = async (
  schemas: WeatherRequest,
  variables: string | string[]
): Promise<Record<string, string>> => {
  const error = await runWithValidation(
    schemas,
    buildRequest({ query: { ...COORDINATES, variables } }),
    buildResponse().res
  );

  expect(error).toBeInstanceOf(HttpError);
  expect((error as HttpError).statusCode).toBe(httpStatus.BAD_REQUEST);

  return (error as HttpError).errors ?? {};
};

describe.each([
  ['forecast', getWeatherForecastRequest],
  ['history', getWeatherHistoryRequest]
] as const)('%s variables query', (_endpoint, schemas) => {
  it('defaults to an empty selection when absent', async () => {
    await expect(parseVariables(schemas)).resolves.toEqual([]);
  });

  it('treats an empty value as an empty selection', async () => {
    await expect(parseVariables(schemas, '')).resolves.toEqual([]);
  });

  it('parses a comma-separated list with trimmed entries', async () => {
    await expect(parseVariables(schemas, ' et0 , moon ')).resolves.toEqual([
      'et0',
      'moon'
    ]);
  });

  it('parses a repeated key', async () => {
    await expect(
      parseVariables(schemas, ['et0', 'soilMoisture'])
    ).resolves.toEqual(['et0', 'soilMoisture']);
  });

  it('collapses duplicate entries', async () => {
    await expect(parseVariables(schemas, 'et0,et0,vpd')).resolves.toEqual([
      'et0',
      'vpd'
    ]);
  });

  it('accepts names that apply to one endpoint only', async () => {
    await expect(
      parseVariables(schemas, 'precipitationProbability,leafWetness')
    ).resolves.toEqual(['precipitationProbability', 'leafWetness']);
  });

  it('rejects an unknown name at the position of the bad entry', async () => {
    const errors = await errorsOf(schemas, 'et0,banana');

    expect(errors).toHaveProperty(['variables.1']);
    expect(errors).not.toHaveProperty(['variables.0']);
  });

  it.each([
    ['after a valid name', 'et0,gdd', 'variables.1'],
    ['as the only selected name', 'gdd', 'variables.0'],
    ['in the repeated-key form', ['gdd', 'et0'], 'variables.0']
  ])(
    'rejects only the retired degree-day name %s',
    async (_form, variables, position) => {
      const errors = await errorsOf(schemas, variables);

      expect(Object.keys(errors)).toEqual([position]);
    }
  );
});
