import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { SpanStatusCode } from '@opentelemetry/api';

const CHILD_TIMEOUT_MS = 30_000;
const PROBE = resolve('tests/apps/__fixtures__/preloadProbe.ts');
const REPORT_PREFIX = 'PROBE:';
const CLIENT_TRACE_ID = '0af7651916cd43dd8448eb211c80319c';
const CLIENT_TRACEPARENT = `00-${CLIENT_TRACE_ID}-b7ad6b7169203331-01`;

type Collected = { path: string; body: Buffer };

const fileUrl = (path: string): string => pathToFileURL(path).href;

const childEnv = (
  endpoint: string,
  overrides: NodeJS.ProcessEnv = {}
): NodeJS.ProcessEnv => ({
  ...Object.fromEntries(
    Object.entries(process.env).filter(
      ([name]) => !name.startsWith('OTEL_') && name !== 'NODE_OPTIONS'
    )
  ),
  NODE_ENV: 'development',
  OTEL_EXPORTER_OTLP_ENDPOINT: endpoint,
  ...overrides
});

describe('instrumentation preloads', () => {
  const requests: Collected[] = [];
  let collector: Server;
  let endpoint: string;
  let workingDirectory: string;

  beforeAll(async () => {
    // Without a `.env` file here, the child keeps the environment given to it.
    workingDirectory = await mkdtemp(join(tmpdir(), 'preload-'));
    collector = createServer((request, response) => {
      const chunks: Buffer[] = [];
      request.on('data', (chunk: Buffer) => chunks.push(chunk));
      request.on('end', () => {
        requests.push({
          path: request.url ?? '',
          body: Buffer.concat(chunks)
        });
        response.end();
      });
    }).listen(0);
    await once(collector, 'listening');
    endpoint = `http://127.0.0.1:${(collector.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    collector.closeAllConnections();
    collector.close();
    await rm(workingDirectory, { recursive: true, force: true });
  });

  const runProbe = async (
    app: string,
    args: string[],
    overrides?: NodeJS.ProcessEnv
  ): Promise<string> => {
    const child = spawn(
      process.execPath,
      [
        '--import',
        fileUrl(require.resolve('tsx')),
        '--import',
        fileUrl(resolve(`src/apps/${app}/instrumentation.ts`)),
        PROBE,
        ...args
      ],
      {
        cwd: workingDirectory,
        env: childEnv(endpoint, overrides),
        timeout: CHILD_TIMEOUT_MS
      }
    );
    let output = '';
    let errors = '';
    child.stdout.on('data', (chunk: Buffer) => (output += chunk.toString()));
    child.stderr.on('data', (chunk: Buffer) => (errors += chunk.toString()));
    const [code] = (await once(child, 'close')) as [number | null];

    expect({ code, errors }).toEqual({ code: 0, errors: '' });
    return output;
  };

  const reportIn = (output: string): unknown => {
    const report = output
      .split('\n')
      .find((line) => line.startsWith(REPORT_PREFIX));
    return JSON.parse(report?.slice(REPORT_PREFIX.length) ?? 'null');
  };

  const wrappingOf = async (
    app: string,
    overrides?: NodeJS.ProcessEnv
  ): Promise<unknown> => {
    return reportIn(await runProbe(app, ['wrapping'], overrides));
  };

  it.each([
    ['agroApi', { web: true, database: true, tracing: true }],
    ['outboxWorker', { web: false, database: true, tracing: true }],
    ['consumerWorker', { web: false, database: true, tracing: true }],
    ['weatherWorker', { web: false, database: false, tracing: false }],
    ['databaseBackup', { web: false, database: false, tracing: false }]
  ])(
    'should instrument what %s traces',
    async (app, expected) => {
      await expect(wrappingOf(app)).resolves.toEqual(expected);
    },
    CHILD_TIMEOUT_MS
  );

  it(
    'should record no span when the environment turns sampling off',
    async () => {
      await expect(
        wrappingOf('outboxWorker', { OTEL_TRACES_SAMPLER: 'always_off' })
      ).resolves.toMatchObject({ database: true, tracing: false });
    },
    CHILD_TIMEOUT_MS
  );

  it(
    'should trace API requests without client data and count each one once',
    async () => {
      requests.length = 0;

      const output = await runProbe('agroApi', ['serve', CLIENT_TRACEPARENT]);

      const payload = (signal: string): Buffer =>
        Buffer.concat(
          requests
            .filter(({ path }) => path === `/v1/${signal}`)
            .map(({ body }) => body)
        );
      const spans = payload('traces');
      const measurements = payload('metrics').toString('latin1');
      expect(spans.toString('latin1')).toContain('GET /api/v1/beds/:id');
      expect(spans.toString('latin1')).not.toMatch(
        /sekret|probe-agent|api\/v1\/health/
      );
      expect(spans.includes(Buffer.from(CLIENT_TRACE_ID, 'hex'))).toBe(false);
      expect(measurements.split('http.server.request.duration')).toHaveLength(
        2
      );
      expect(measurements).not.toContain('@opentelemetry/instrumentation');
      expect(reportIn(output)).toEqual({
        failedSpanStatus: SpanStatusCode.ERROR
      });
    },
    CHILD_TIMEOUT_MS
  );

  it(
    'should send the last log entry of the backup process before it exits',
    async () => {
      requests.length = 0;
      const child = spawn(
        process.execPath,
        [
          '--import',
          fileUrl(require.resolve('tsx')),
          '--import',
          fileUrl(resolve('src/apps/databaseBackup/instrumentation.ts')),
          resolve('src/apps/databaseBackup/runOnce.ts')
        ],
        {
          cwd: workingDirectory,
          env: childEnv(endpoint, { BACKUP_MONGO_URI: '' }),
          stdio: 'ignore',
          timeout: CHILD_TIMEOUT_MS
        }
      );

      const [code] = (await once(child, 'close')) as [number | null];

      const logs = Buffer.concat(
        requests
          .filter(({ path }) => path === '/v1/logs')
          .map(({ body }) => body)
      ).toString('latin1');
      expect(code).toBe(1);
      expect(logs).toContain('database-backup');
      expect(logs).toContain(
        'Database backup could not start: invalid configuration'
      );
    },
    CHILD_TIMEOUT_MS
  );
});
