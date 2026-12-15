import {
  ROOT_CONTEXT,
  SpanKind,
  SpanStatusCode,
  trace
} from '@opentelemetry/api';

import {
  markActiveSpanFailed,
  runInSpan
} from '../../../../../src/Contexts/shared/infrastructure/telemetry/runInSpan.js';
import { createError } from '../../../../../src/shared/errors/index.js';
import {
  startTestTracing,
  type TestTracing
} from './__fixtures__/testTracing.js';

const PARENT = {
  traceId: '0af7651916cd43dd8448eb211c80319c',
  spanId: 'b7ad6b7169203331',
  traceFlags: 1
};

const SPAN = {
  name: 'send agro.events',
  kind: SpanKind.PRODUCER,
  attributes: { 'messaging.system': 'kafka' }
};

describe('runInSpan', () => {
  let tracing: TestTracing;

  beforeEach(() => {
    tracing = startTestTracing();
  });

  afterEach(async () => {
    await tracing.shutdown();
  });

  it('should run the operation inside the span and end it', async () => {
    const activeSpanId = await runInSpan(SPAN, () =>
      Promise.resolve(trace.getActiveSpan()?.spanContext().spanId)
    );

    const [span] = tracing.finishedSpans();
    expect(span?.spanContext().spanId).toBe(activeSpanId);
    expect(span).toMatchObject(SPAN);
    expect(span?.status.code).toBe(SpanStatusCode.UNSET);
  });

  it('should start the span under the given parent context', async () => {
    const parent = trace.setSpanContext(ROOT_CONTEXT, PARENT);

    await runInSpan({ ...SPAN, parent }, () => Promise.resolve());

    const [span] = tracing.finishedSpans();
    expect(span?.spanContext().traceId).toBe(PARENT.traceId);
    expect(span?.parentSpanContext?.spanId).toBe(PARENT.spanId);
  });

  it('should rethrow the same error and record only its type', async () => {
    const failure = createError.internal('duplicate key: grower@example.org');

    await expect(runInSpan(SPAN, () => Promise.reject(failure))).rejects.toBe(
      failure
    );

    const [span] = tracing.finishedSpans();
    expect(span?.status).toEqual({ code: SpanStatusCode.ERROR });
    expect(span?.attributes['error.type']).toBe(failure.name);
    expect(span?.events).toEqual([]);
  });

  it('should mark the active span for an error that the caller catches', async () => {
    await runInSpan(SPAN, () => {
      markActiveSpanFailed(new TypeError('boom'));
      return Promise.resolve();
    });

    const [span] = tracing.finishedSpans();
    expect(span?.status).toEqual({ code: SpanStatusCode.ERROR });
    expect(span?.attributes['error.type']).toBe('TypeError');
  });

  it('should name a thrown value that is not an error', async () => {
    await runInSpan(SPAN, () => {
      markActiveSpanFailed('boom');
      return Promise.resolve();
    });

    expect(tracing.finishedSpans()[0]?.attributes['error.type']).toBe('_OTHER');
  });
});
