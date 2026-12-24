import { readFileSync } from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { Then, When } from '@cucumber/cucumber';
import { assert } from 'chai';
import { load } from 'js-yaml';
import { assertResponseMatchesOpenApi } from 'pure-openapi-assert';
import request from 'supertest';

import { random } from '../../../../Contexts/shared/fixtures/random.js';
import { SECURITY_HEADERS } from '../../middlewares/fixtures/refusalHeaders.js';
import {
  contractOperations,
  type ContractMethod
} from '../../openapi/fixtures/undeclaredRefusals.js';
import {
  interpolateRoute,
  suite,
  toHeaderRecord,
  tokenFor,
  type AgroWorld,
  type OperationAnswer,
  type Role
} from './utils/index.js';

const OPENAPI_SPEC_PATH = path.resolve(
  process.cwd(),
  'src/apps/agroApi/openapi/openapi.yaml'
);

const INVALID_JSON = '{"notes":';
const OVERSIZED_BODY_BYTES = 1_100_000;

type RawBody = {
  content: string | Buffer;
  compression?: string;
};

const sendRawBody = (
  method: ContractMethod,
  route: string,
  { content, compression }: RawBody
): request.Test => {
  const verb = method.toLowerCase() as Lowercase<ContractMethod>;
  const pending = request(suite().httpServer)
    [verb](route)
    .set('Content-Type', 'application/json')
    // Superagent turns a Buffer of a JSON request into text otherwise.
    .serialize((raw: unknown) => raw as string);

  if (compression !== undefined) {
    pending.set('Content-Encoding', compression);
  }

  return pending.send(content);
};

const withFilledParameters = (contractPath: string): string =>
  contractPath.replaceAll(/\{[^{}]+\}/g, () => random.uuid());

const sendToEveryOperation = async (
  world: AgroWorld,
  body: RawBody
): Promise<void> => {
  const operations = contractOperations(
    load(readFileSync(OPENAPI_SPEC_PATH, 'utf8'))
  );

  world.operationAnswers = await Promise.all(
    operations.map(async ({ method, path: contractPath }) => {
      const route = withFilledParameters(contractPath);

      return {
        operation: `${method} ${contractPath}`,
        method,
        route,
        response: await sendRawBody(method, route, body)
      };
    })
  );
};

const failedOperations = async (
  world: AgroWorld,
  check: (answer: OperationAnswer) => void | Promise<void>
): Promise<string[]> => {
  const answers = world.operationAnswers ?? [];
  assert.isNotEmpty(answers, 'No operation of the contract was called');

  const outcomes = await Promise.all(
    answers.map(async (answer) => {
      try {
        await check(answer);
        return [];
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        return [`${answer.operation}: ${reason}`];
      }
    })
  );

  return outcomes.flat();
};

When(
  'every operation of the contract receives a body that is not valid JSON',
  async function (this: AgroWorld) {
    await sendToEveryOperation(this, { content: INVALID_JSON });
  }
);

When(
  'every operation of the contract receives a compressed body that grows over the size limit',
  async function (this: AgroWorld) {
    await sendToEveryOperation(this, {
      content: gzipSync(
        JSON.stringify({ notes: 'x'.repeat(OVERSIZED_BODY_BYTES) })
      ),
      compression: 'gzip'
    });
  }
);

When(
  'every operation of the contract receives a body with an unknown compression',
  async function (this: AgroWorld) {
    await sendToEveryOperation(this, {
      content: '{}',
      compression: 'unknown'
    });
  }
);

When(
  'I send a POST {role} request to {string} with the raw body',
  function (this: AgroWorld, role: Role, route: string, content: string) {
    this.route = interpolateRoute(route, this.placeholders());
    this.method = 'POST';
    this.request = sendRawBody(this.method, this.route, { content }).set(
      'Authorization',
      `Bearer ${tokenFor(this, role)}`
    );
  }
);

When(
  'I send a GET request to {string} with the raw body',
  function (this: AgroWorld, route: string, content: string) {
    this.route = interpolateRoute(route, this.placeholders());
    this.method = 'GET';
    this.request = sendRawBody(this.method, this.route, { content });
  }
);

Then(
  'every operation should answer {int} as the contract declares',
  async function (this: AgroWorld, status: number) {
    const failures = await failedOperations(
      this,
      async ({ method, route, response }) => {
        assert.strictEqual(response.status, status);
        await assertResponseMatchesOpenApi({
          specPath: OPENAPI_SPEC_PATH,
          path: route,
          method,
          status: response.status,
          body: response.body,
          headers: toHeaderRecord(response.headers)
        });
      }
    );

    assert.isEmpty(failures, failures.join('\n'));
  }
);

Then(
  'every refusal should carry the security headers and not name the framework',
  async function (this: AgroWorld) {
    const failures = await failedOperations(this, ({ response }) => {
      const headers = toHeaderRecord(response.headers);

      assert.containsAllKeys(headers, [...SECURITY_HEADERS]);
      assert.notProperty(headers, 'x-powered-by');
    });

    assert.isEmpty(failures, failures.join('\n'));
  }
);
