import { context, trace, TraceFlags } from '@opentelemetry/api';

import {
  captureTraceContext,
  extractTraceContext,
  toTraceHeaders
} from '../../../../../src/Contexts/shared/infrastructure/telemetry/traceContext.js';
import {
  startTestTracing,
  type TestTracing
} from './__fixtures__/testTracing.js';

const TRACE_ID = '0af7651916cd43dd8448eb211c80319c';
const SPAN_ID = 'b7ad6b7169203331';
const TRACEPARENT = `00-${TRACE_ID}-${SPAN_ID}-01`;

describe('trace context', () => {
  let tracing: TestTracing;

  beforeEach(() => {
    tracing = startTestTracing();
  });

  afterEach(async () => {
    await tracing.shutdown();
  });

  const inSpan = <T>(operation: () => T): T =>
    trace.getTracer('test').startActiveSpan('operation', (span) => {
      try {
        return operation();
      } finally {
        span.end();
      }
    });

  const spanContextOf = (carrier: Record<string, unknown>) =>
    trace.getSpanContext(extractTraceContext(carrier));

  it('should capture nothing without an active span', () => {
    expect(captureTraceContext()).toBeUndefined();
    expect(toTraceHeaders()).toEqual({});
  });

  it('should keep the trace id and the sampled flag through capture and extraction', () => {
    const { captured, traceId } = inSpan(() => ({
      captured: captureTraceContext(),
      traceId: trace.getSpan(context.active())?.spanContext().traceId
    }));

    const extracted = spanContextOf({ ...captured });

    expect(captured?.traceparent).toContain(traceId);
    expect(extracted?.traceId).toBe(traceId);
    expect(extracted?.traceFlags).toBe(TraceFlags.SAMPLED);
  });

  it('should keep the trace state of the active span', () => {
    const parent = extractTraceContext({
      traceparent: TRACEPARENT,
      tracestate: 'vendor=value'
    });

    const captured = context.with(parent, captureTraceContext);

    expect(captured).toEqual({
      traceparent: TRACEPARENT,
      tracestate: 'vendor=value'
    });
  });

  it.each([
    ['text', TRACEPARENT],
    ['bytes', Buffer.from(TRACEPARENT)],
    ['a repeated header', [Buffer.from(TRACEPARENT)]]
  ])('should read a header given as %s', (_case, value) => {
    expect(spanContextOf({ traceparent: value })).toMatchObject({
      traceId: TRACE_ID,
      spanId: SPAN_ID
    });
  });

  it.each([
    ['no headers', {}],
    ['a malformed value', { traceparent: 'not-a-trace' }],
    ['a value that is not text', { traceparent: 42 }]
  ])('should give a context without a parent for %s', (_case, carrier) => {
    expect(spanContextOf(carrier)).toBeUndefined();
  });

  it('should ignore the active span when the carrier has no context', () => {
    expect(inSpan(() => spanContextOf({}))).toBeUndefined();
  });
});
