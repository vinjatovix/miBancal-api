import type { Attributes, Histogram, Meter } from '@opentelemetry/api';
import type { NextFunction, Request, RequestHandler, Response } from 'express';

import { getRouteTemplate } from './helpers/index.js';

const HTTP_SERVER_DURATION_METRIC = 'http.server.request.duration';

const HTTP_METRIC_ATTRIBUTE_NAMES = {
  method: 'http.request.method',
  route: 'http.route',
  statusCode: 'http.response.status_code',
  errorType: 'error.type'
} as const;

const OTHER_METHOD = '_OTHER';
const ABORTED_ERROR_TYPE = 'aborted';

// Node's parser accepts WebDAV and other methods; each would become a group.
const STANDARD_METHODS: ReadonlySet<string> = new Set([
  'GET',
  'HEAD',
  'POST',
  'PUT',
  'DELETE',
  'CONNECT',
  'OPTIONS',
  'TRACE',
  'PATCH'
]);

// The semantic-convention buckets plus 0.15 s, so that both latency budgets
// (100 ms reads, 150 ms writes) are bucket edges.
const DURATION_BUCKETS_SECONDS = [
  0.005, 0.01, 0.025, 0.05, 0.075, 0.1, 0.15, 0.25, 0.5, 0.75, 1, 2.5, 5, 7.5,
  10
];

const NANOSECONDS_PER_SECOND = 1e9;

const normalizeMethod = (method: string): string =>
  STANDARD_METHODS.has(method) ? method : OTHER_METHOD;

// An aborted request has no real status: Express leaves 200 by default.
const buildAttributes = (
  req: Request,
  res: Response,
  aborted: boolean
): Attributes => ({
  [HTTP_METRIC_ATTRIBUTE_NAMES.method]: normalizeMethod(req.method),
  [HTTP_METRIC_ATTRIBUTE_NAMES.route]: getRouteTemplate(req),
  ...(aborted
    ? { [HTTP_METRIC_ATTRIBUTE_NAMES.errorType]: ABORTED_ERROR_TYPE }
    : { [HTTP_METRIC_ATTRIBUTE_NAMES.statusCode]: res.statusCode })
});

const createDurationHistogram = (meter: Meter): Histogram =>
  meter.createHistogram(HTTP_SERVER_DURATION_METRIC, {
    description: 'Duration of HTTP server requests.',
    unit: 's',
    advice: { explicitBucketBoundaries: DURATION_BUCKETS_SECONDS }
  });

export const createHttpServerMetricsMiddleware = (
  meter: Meter
): RequestHandler => {
  const duration = createDurationHistogram(meter);

  return (req: Request, res: Response, next: NextFunction): void => {
    const startedAt = process.hrtime.bigint();
    let recorded = false;

    const record = (aborted: boolean): void => {
      if (recorded) return;
      recorded = true;
      const elapsedSeconds =
        Number(process.hrtime.bigint() - startedAt) / NANOSECONDS_PER_SECOND;
      duration.record(elapsedSeconds, buildAttributes(req, res, aborted));
    };

    res.once('finish', () => {
      record(false);
    });
    // A response that ended but lost its connection before flushing never
    // emits 'finish'; it still has its real status.
    res.once('close', () => {
      record(!res.writableEnded);
    });

    next();
  };
};
