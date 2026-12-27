import httpStatus from 'http-status';

import {
  listPlantRelationsRequest,
  scopedCreatePlantRelationBody
} from '../../../../../src/apps/agroApi/controllers/PlantRelations/requestSchemas.js';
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

const relationBetween = (source: object, target: object) => ({
  id: random.uuid(),
  source,
  target,
  type: 'beneficial',
  mechanism: 'pest_repellent',
  strength: 4,
  proximity: { minDistanceCm: 0, maxDistanceCm: 50 },
  reason: 'Keeps the pests of its neighbours away.'
});

const refusedPathsOf = (body: unknown): string[] =>
  scopedCreatePlantRelationBody
    .safeParse(body)
    .error?.issues.map(({ path }) => path.join('.')) ?? [];

describe('PlantRelation requestSchemas', () => {
  describe('scopedCreatePlantRelationBody', () => {
    it('should refuse the same genus written with another letter case', () => {
      const body = relationBetween(
        { scope: 'genus', value: 'Tagetes' },
        { scope: 'genus', value: 'TAGETES' }
      );

      expect(refusedPathsOf(body)).toEqual(['target']);
    });

    it('should accept two different genera', () => {
      const body = relationBetween(
        { scope: 'genus', value: 'Tagetes' },
        { scope: 'genus', value: 'Solanum' }
      );

      expect(scopedCreatePlantRelationBody.safeParse(body).success).toBe(true);
    });

    it('should accept a plant and a family that share their id', () => {
      const value = random.uuid();
      const body = relationBetween(
        { scope: 'plant', value },
        { scope: 'family', value }
      );

      expect(scopedCreatePlantRelationBody.safeParse(body).success).toBe(true);
    });

    it('should accept a genus that relates to every plant', () => {
      const body = relationBetween(
        { scope: 'genus', value: 'Tagetes' },
        { scope: 'all' }
      );

      expect(scopedCreatePlantRelationBody.safeParse(body).success).toBe(true);
    });

    it('should refuse a source without a value', () => {
      const body = relationBetween({ scope: 'genus' }, { scope: 'genus' });

      expect(refusedPathsOf(body)).toContain('source.value');
    });
  });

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
