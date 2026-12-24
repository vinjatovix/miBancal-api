import { z } from 'zod';

const HTTP_METHODS = [
  'get',
  'put',
  'post',
  'delete',
  'options',
  'head',
  'patch',
  'trace'
] as const;

export const SHARED_REFUSALS: Readonly<Record<string, string>> = {
  '400': '#/components/responses/ValidationError',
  '413': '#/components/responses/PayloadTooLargeError',
  '415': '#/components/responses/UnsupportedMediaTypeError',
  '429': '#/components/responses/TooManyRequestsError'
};

const contractSchema = z.object({
  paths: z.record(z.string(), z.record(z.string(), z.unknown()))
});

const operationSchema = z.object({
  responses: z.record(z.string(), z.unknown())
});

export type ContractMethod = Uppercase<(typeof HTTP_METHODS)[number]>;

export type ContractOperation = {
  method: ContractMethod;
  path: string;
  responses: Record<string, unknown>;
};

export const contractOperations = (contract: unknown): ContractOperation[] =>
  Object.entries(contractSchema.parse(contract).paths).flatMap(
    ([path, pathItem]) =>
      HTTP_METHODS.filter((method) => method in pathItem).map((method) => ({
        method: method.toUpperCase() as ContractMethod,
        path,
        responses: operationSchema.parse(pathItem[method]).responses
      }))
  );

const isOnlyReferenceTo = (response: unknown, reference: string): boolean =>
  typeof response === 'object' &&
  response !== null &&
  Object.keys(response).length === 1 &&
  '$ref' in response &&
  response.$ref === reference;

export const undeclaredRefusals = (contract: unknown): string[] =>
  contractOperations(contract).flatMap(({ method, path, responses }) =>
    Object.entries(SHARED_REFUSALS)
      .filter(
        ([status, reference]) =>
          !isOnlyReferenceTo(responses[status], reference)
      )
      .map(([status]) => `${method} ${path} ${status}`)
  );
