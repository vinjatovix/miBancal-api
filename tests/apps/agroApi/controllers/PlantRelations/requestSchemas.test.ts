import httpStatus from 'http-status';

import { listPlantRelationsRequest } from '../../../../../src/apps/agroApi/controllers/PlantRelations/requestSchemas.js';
import { getValidatedRequest } from '../../../../../src/apps/agroApi/middlewares/validateRequest.js';
import { REQUEST_LIMITS } from '../../../../../src/apps/agroApi/shared/requestSchemas.js';
import { HttpError } from '../../../../../src/shared/errors/index.js';
import { random } from '../../../../Contexts/shared/fixtures/random.js';
import {
  buildRequest,
  buildResponse,
  runWithValidation
} from '../../shared/fixtures/httpFakes.js';

type Query = Record<string, unknown>;

const ONE_OPERATOR = 'Use one operator per field';

const uuids = (count: number): string[] =>
  Array.from({ length: count }, () => random.uuid());

const errorsOf = async (query: Query): Promise<Record<string, string>> => {
  const error = await runWithValidation(
    listPlantRelationsRequest,
    buildRequest({ query }),
    buildResponse().res
  );

  expect(error).toBeInstanceOf(HttpError);
  expect((error as HttpError).statusCode).toBe(httpStatus.BAD_REQUEST);

  return (error as HttpError).errors ?? {};
};

const queryOf = async (query: Query) => {
  const { res } = buildResponse();
  const error = await runWithValidation(
    listPlantRelationsRequest,
    buildRequest({ query }),
    res
  );
  expect(error).toBeUndefined();

  return getValidatedRequest(res, listPlantRelationsRequest).query;
};

describe('PlantRelation requestSchemas', () => {
  describe('listPlantRelationsRequest filter[appliesToPlantId]', () => {
    it('should accept one plant with eq', async () => {
      const [id] = uuids(1);

      const query = await queryOf({ filter: { appliesToPlantId: { eq: id } } });

      expect(query.filter).toEqual({ appliesToPlantId: { eq: id } });
    });

    it.each([1, REQUEST_LIMITS.batchIds])(
      'should accept %i plants with in',
      async (count) => {
        const ids = uuids(count);

        const query = await queryOf({
          filter: { appliesToPlantId: { in: ids.join(',') } }
        });

        expect(query.filter?.appliesToPlantId?.in).toEqual(ids);
      }
    );

    it.each([
      ['distinct plants', uuids(REQUEST_LIMITS.batchIds + 1)],
      [
        'entries repeating one plant',
        Array.from({ length: REQUEST_LIMITS.batchIds + 1 }, () => uuids(1)[0])
      ]
    ])('should reject more than the cap of %s', async (_label, ids) => {
      const errors = await errorsOf({
        filter: { appliesToPlantId: { in: ids } }
      });

      expect(Object.keys(errors)).toEqual(['filter.appliesToPlantId.in']);
    });

    it('should reject a list with no entry', async () => {
      const errors = await errorsOf({
        filter: { appliesToPlantId: { in: ' , ' } }
      });

      expect(Object.keys(errors)).toEqual(['filter.appliesToPlantId.in']);
    });

    it('should report a malformed id at its index', async () => {
      const errors = await errorsOf({
        filter: { appliesToPlantId: { in: `${random.uuid()},not-a-uuid` } }
      });

      expect(Object.keys(errors)).toEqual(['filter.appliesToPlantId.in.1']);
    });

    it('should reject eq and in together', async () => {
      const [first, second] = uuids(2);

      const errors = await errorsOf({
        filter: { appliesToPlantId: { eq: first, in: second } }
      });

      expect(errors).toEqual({ 'filter.appliesToPlantId': ONE_OPERATOR });
    });
  });
});
