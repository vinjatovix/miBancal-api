import { readFileSync } from 'node:fs';
import path from 'node:path';
import { load } from 'js-yaml';

import {
  contractOperations,
  SHARED_REFUSALS,
  undeclaredRefusals,
  type ContractOperation
} from './fixtures/undeclaredRefusals.js';

const OPEN_API_SPEC_PATH = path.resolve(
  process.cwd(),
  'src/apps/agroApi/openapi/openapi.yaml'
);

type Contract = {
  paths: Record<string, Record<string, { responses: Record<string, unknown> }>>;
};

const publishedContract = (): Contract =>
  load(readFileSync(OPEN_API_SPEC_PATH, 'utf8')) as Contract;

const declaredResponses = (
  contract: Contract,
  { method, path: route }: ContractOperation
): Record<string, unknown> => {
  const operation = contract.paths[route]?.[method.toLowerCase()];

  if (operation === undefined) {
    throw new TypeError(`the contract has no ${method} ${route}`);
  }

  return operation.responses;
};

describe('shared refusals in the published contract', () => {
  it('declares the four shared refusals in every operation', () => {
    const contract = publishedContract();

    expect(contractOperations(contract)).not.toHaveLength(0);
    expect(undeclaredRefusals(contract)).toEqual([]);
  });

  it('names the operation and the refusal of each removed declaration', () => {
    const contract = publishedContract();
    const declarations = contractOperations(contract).flatMap((operation) =>
      Object.keys(SHARED_REFUSALS).map((status) => ({
        gap: `${operation.method} ${operation.path} ${status}`,
        status,
        responses: declaredResponses(contract, operation)
      }))
    );

    const gapsAfterEachRemoval = declarations.map(({ status, responses }) => {
      const declaration = responses[status];
      delete responses[status];
      const gaps = undeclaredRefusals(contract);
      responses[status] = declaration;

      return gaps;
    });

    expect(gapsAfterEachRemoval).not.toHaveLength(0);
    expect(gapsAfterEachRemoval).toEqual(declarations.map(({ gap }) => [gap]));
  });

  it.each([
    'GET',
    'PUT',
    'POST',
    'DELETE',
    'OPTIONS',
    'HEAD',
    'PATCH',
    'TRACE'
  ])('names the four missing refusals of a %s operation', (method) => {
    const contract = {
      paths: { '/seeds': { [method.toLowerCase()]: { responses: {} } } }
    };

    expect(undeclaredRefusals(contract)).toEqual([
      `${method} /seeds 400`,
      `${method} /seeds 413`,
      `${method} /seeds 415`,
      `${method} /seeds 429`
    ]);
  });

  it.each([
    {
      declaration: 'another shared response',
      response: { $ref: '#/components/responses/NotFoundError' }
    },
    {
      declaration: 'its own content',
      response: { description: 'Unsupported body' }
    },
    {
      declaration: 'its own description next to the shared response',
      response: {
        $ref: '#/components/responses/UnsupportedMediaTypeError',
        description: 'Unsupported body'
      }
    }
  ])('names a refusal declared with $declaration', ({ response }) => {
    const contract = publishedContract();
    const [operation] = contractOperations(contract);

    if (operation === undefined) {
      throw new TypeError('the contract has no operation');
    }

    declaredResponses(contract, operation)['415'] = response;

    expect(undeclaredRefusals(contract)).toEqual([
      `${operation.method} ${operation.path} 415`
    ]);
  });
});
