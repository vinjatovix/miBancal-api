import { once } from 'node:events';
import http from 'node:http';
import { createRequire } from 'node:module';
import type { AddressInfo } from 'node:net';

import { metrics, trace } from '@opentelemetry/api';

import { createHttpServerMetricsMiddleware } from '../../../src/apps/agroApi/middlewares/httpServerMetrics.js';
import { stopTelemetry } from '../../../src/Contexts/shared/infrastructure/telemetry/stopTelemetry.js';

const REPORT_PREFIX = 'PROBE:';

const require = createRequire(import.meta.url);

const isWrapped = (target: unknown): boolean =>
  typeof target === 'function' && '__wrapped' in target;

// Read from the cache: requiring the file here would itself trigger the patch.
const isDatabaseCommandWrapped = (): boolean => {
  const loaded = require.cache[
    require.resolve('mongodb/lib/cmap/connection.js')
  ]?.exports as { Connection: { prototype: { command: unknown } } };

  return isWrapped(loaded.Connection.prototype.command);
};

const report = (content: object): void => {
  process.stdout.write(`${REPORT_PREFIX}${JSON.stringify(content)}\n`);
};

const reportWrapping = async (): Promise<void> => {
  await import('express');
  await import('mongodb');
  const span = trace.getTracer('probe').startSpan('probe');

  report({
    // eslint-disable-next-line @typescript-eslint/unbound-method -- read only to detect the instrumentation wrapper, never invoked
    web: isWrapped(http.Server.prototype.emit),
    database: isDatabaseCommandWrapped(),
    tracing: span.isRecording()
  });
};

const serveRequests = async (traceparent: string): Promise<void> => {
  const { default: express, Router } = await import('express');
  const app = express();
  const router = Router();
  app.use(createHttpServerMetricsMiddleware(metrics.getMeter('probe')));
  for (const route of ['/api/v1/beds/:id', '/api/v1/health']) {
    router.get(route, (_request, response) => {
      response.json({});
    });
  }
  let failedSpan: unknown;
  router.get('/api/v1/failure', (_request, response) => {
    failedSpan = trace.getActiveSpan();
    response.status(500).json({});
  });
  app.use(router);

  const server = app.listen(0);
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;
  const base = `http://127.0.0.1:${port}/api/v1`;
  const headers = { traceparent, 'user-agent': 'probe-agent-xyz' };
  const paths = [
    '/beds/7?token=sekret-token-value&q=sekret-query-value',
    '/health',
    '/failure'
  ];
  await Promise.all(
    paths.map(async (path) => {
      const response = await fetch(`${base}${path}`, { headers });
      await response.arrayBuffer();
    })
  );
  server.closeAllConnections();
  server.close();
  const { status } = failedSpan as { status: { code: number } };
  report({ failedSpanStatus: status.code });
};

const [mode, traceparent = ''] = process.argv.slice(2);

if (mode === 'serve') {
  await serveRequests(traceparent);
} else {
  await reportWrapping();
}
await stopTelemetry();
