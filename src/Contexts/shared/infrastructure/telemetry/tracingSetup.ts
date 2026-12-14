import type { IncomingMessage } from 'node:http';

import type { Span } from '@opentelemetry/api';
import type { Instrumentation } from '@opentelemetry/instrumentation';
import type { HttpInstrumentationConfig } from '@opentelemetry/instrumentation-http';
import type { MongoDBInstrumentationConfig } from '@opentelemetry/instrumentation-mongodb';
import type {
  AggregationOption,
  ViewOptions
} from '@opentelemetry/sdk-metrics';
import type {
  BatchSpanProcessorOptions,
  SpanExporter,
  SpanProcessor
} from '@opentelemetry/sdk-trace';

import { OutageNoticingSpanExporter } from './OutageNoticingSpanExporter.js';
import { SanitizingSpanExporter } from './SanitizingSpanExporter.js';
import { batchSpanProcessorLimits } from './telemetryEnv.js';

export type HttpTracing = {
  ignoredPath: string;
  routeOf: (request: IncomingMessage) => string;
};

export type Tracing = { http?: HttpTracing };

export type TracingSdk = {
  createBatchSpanProcessor: (
    options: BatchSpanProcessorOptions
  ) => SpanProcessor;
  createTraceExporter: () => SpanExporter;
  createHttpInstrumentation: (
    config: HttpInstrumentationConfig
  ) => Instrumentation;
  createMongoDbInstrumentation: (
    config: MongoDBInstrumentationConfig
  ) => Instrumentation;
  dropAggregation: AggregationOption;
};

export type TracingConfiguration = {
  spanProcessors: SpanProcessor[];
  instrumentations: Instrumentation[];
  views: ViewOptions[];
};

// The API records its own request metrics, which the HTTP instrumentation would
// duplicate; nothing reads the MongoDB ones.
const SILENCED_METER_SCOPES = [
  '@opentelemetry/instrumentation-http',
  '@opentelemetry/instrumentation-mongodb'
];

export const loadTracingSdk = async (): Promise<TracingSdk> => {
  const [sdkTrace, traceExporter, http, mongodb, sdkMetrics] =
    await Promise.all([
      import('@opentelemetry/sdk-trace'),
      import('@opentelemetry/exporter-trace-otlp-proto'),
      import('@opentelemetry/instrumentation-http'),
      import('@opentelemetry/instrumentation-mongodb'),
      import('@opentelemetry/sdk-metrics')
    ]);

  return {
    createBatchSpanProcessor: (options) =>
      new sdkTrace.BatchSpanProcessor(options),
    createTraceExporter: () => new traceExporter.OTLPTraceExporter(),
    createHttpInstrumentation: (config) => new http.HttpInstrumentation(config),
    createMongoDbInstrumentation: (config) =>
      new mongodb.MongoDBInstrumentation(config),
    dropAggregation: { type: sdkMetrics.AggregationType.DROP }
  };
};

const isUnder = (url: string, path: string): boolean => {
  const [requested = ''] = url.split('?');

  return requested === path || requested.startsWith(`${path}/`);
};

const nameServerSpan = (
  span: Span,
  request: IncomingMessage,
  routeOf: HttpTracing['routeOf']
): void => {
  const route = routeOf(request);
  // A route template starts with `/`; an unmatched request keeps the method.
  if (!route.startsWith('/')) return;

  span.updateName(`${request.method} ${route}`);
  span.setAttribute('http.route', route);
};

const httpInstrumentationConfig = ({
  ignoredPath,
  routeOf
}: HttpTracing): HttpInstrumentationConfig => ({
  disableOutgoingRequestInstrumentation: true,
  ignoreIncomingRequestHook: (request) =>
    isUnder(request.url ?? '', ignoredPath),
  applyCustomAttributesOnSpan: (span, request) => {
    nameServerSpan(span, request as IncomingMessage, routeOf);
  }
});

export const buildTracing = (
  sdk: TracingSdk,
  { http }: Tracing
): TracingConfiguration => ({
  spanProcessors: [
    sdk.createBatchSpanProcessor({
      exporter: new OutageNoticingSpanExporter(
        new SanitizingSpanExporter(sdk.createTraceExporter())
      ),
      ...batchSpanProcessorLimits(process.env)
    })
  ],
  instrumentations: [
    // Without a parent, background polling would start a trace on each query.
    sdk.createMongoDbInstrumentation({ requireParentSpan: true }),
    ...(http
      ? [sdk.createHttpInstrumentation(httpInstrumentationConfig(http))]
      : [])
  ],
  views: SILENCED_METER_SCOPES.map((meterName) => ({
    meterName,
    aggregation: sdk.dropAggregation
  }))
});
