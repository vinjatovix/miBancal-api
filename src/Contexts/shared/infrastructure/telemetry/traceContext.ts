import {
  context,
  type Context,
  defaultTextMapSetter,
  ROOT_CONTEXT,
  type TextMapGetter
} from '@opentelemetry/api';
import { W3CTraceContextPropagator } from '@opentelemetry/core';

import type { TraceContext } from '../../application/outbox/index.js';

// Never the global propagator: it stays empty so the API ignores the trace
// context that a client sends.
const propagator = new W3CTraceContextPropagator();

const toText = (value: unknown): string | undefined => {
  if (Array.isArray(value)) return toText(value[0]);
  if (Buffer.isBuffer(value)) return value.toString('utf8');
  return typeof value === 'string' ? value : undefined;
};

const headerGetter: TextMapGetter<Record<string, unknown>> = {
  keys: (carrier) => Object.keys(carrier),
  get: (carrier, key) => toText(carrier[key])
};

export const toTraceHeaders = (): Record<string, string> => {
  const headers: Record<string, string> = {};
  propagator.inject(context.active(), headers, defaultTextMapSetter);
  return headers;
};

export const captureTraceContext = (): TraceContext | undefined => {
  const { traceparent, tracestate } = toTraceHeaders();
  if (traceparent === undefined) return undefined;

  return { traceparent, ...(tracestate ? { tracestate } : {}) };
};

export const extractTraceContext = (carrier: object = {}): Context =>
  propagator.extract(ROOT_CONTEXT, carrier, headerGetter);
