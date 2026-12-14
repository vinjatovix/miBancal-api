import type { ReadableSpan } from '@opentelemetry/sdk-trace';

import { SanitizingSpanExporter } from '../../../../../src/Contexts/shared/infrastructure/telemetry/SanitizingSpanExporter.js';
import {
  buildFakeSpanExporter,
  buildReadableSpan,
  buildSeededSpan,
  type FakeSpanExporter,
  KEPT_SPAN_ATTRIBUTES,
  MASKED_SPAN_ATTRIBUTES,
  SEEDED_SPAN_ATTRIBUTES,
  SENSITIVE_SPAN_ATTRIBUTES,
  SPAN_CONTEXT
} from './__fixtures__/spanFixtures.js';

describe('SanitizingSpanExporter', () => {
  let inner: FakeSpanExporter;
  let exporter: SanitizingSpanExporter;

  beforeEach(() => {
    inner = buildFakeSpanExporter();
    exporter = new SanitizingSpanExporter(inner);
  });

  const exported = (span: ReadableSpan): ReadableSpan => {
    exporter.export([span], jest.fn());
    const [copy] = inner.export.mock.calls[0]?.[0] ?? [];
    if (copy === undefined) throw new TypeError('No span was exported');
    return copy;
  };

  it('should keep only the attributes without personal or secret data', () => {
    expect(exported(buildReadableSpan()).attributes).toEqual(
      KEPT_SPAN_ATTRIBUTES
    );
  });

  it('should keep the status code without its message', () => {
    const span = buildReadableSpan();

    expect(exported(span).status).toEqual({ code: span.status.code });
  });

  it('should drop exception events only', () => {
    const names = exported(buildReadableSpan()).events.map(({ name }) => name);

    expect(names).toEqual(['checkpoint']);
  });

  it('should keep the identity and timing of the span', () => {
    const span = buildReadableSpan({
      parentSpanContext: SPAN_CONTEXT,
      links: [{ context: SPAN_CONTEXT }]
    });

    const copy = exported(span);

    expect(copy.spanContext()).toBe(SPAN_CONTEXT);
    expect(copy).toMatchObject({
      name: span.name,
      kind: span.kind,
      parentSpanContext: SPAN_CONTEXT,
      startTime: span.startTime,
      endTime: span.endTime,
      duration: span.duration,
      links: span.links,
      resource: span.resource,
      instrumentationScope: span.instrumentationScope
    });
  });

  it('should not change the span it receives', () => {
    const span = buildReadableSpan();

    exported(span);

    expect(span.attributes).toMatchObject(SENSITIVE_SPAN_ATTRIBUTES);
    expect(span.events).toHaveLength(2);
    expect(span.status.message).toBeDefined();
  });

  it('should mask the attributes of the span, its events and its links', () => {
    const copy = exported(buildSeededSpan());

    expect(copy.attributes).toEqual(MASKED_SPAN_ATTRIBUTES);
    expect(copy.events).toEqual([
      expect.objectContaining({
        name: 'checkpoint',
        attributes: MASKED_SPAN_ATTRIBUTES
      })
    ]);
    expect(copy.links).toEqual([
      { context: SPAN_CONTEXT, attributes: MASKED_SPAN_ATTRIBUTES }
    ]);
  });

  it.each([
    'password',
    'token',
    'authorization',
    'cookie',
    'secret',
    'apikey',
    'email',
    'latitude',
    'longitude',
    'position',
    'coordinates',
    'username'
  ])('should redact a span attribute holding %s', (category) => {
    const name = `app.${category}`;

    const copy = exported(
      buildReadableSpan({ attributes: { [name]: 'seeded-value' } })
    );

    expect(copy.attributes).toEqual({ [name]: '[REDACTED]' });
  });

  it('should leave the seeded values on the span it receives', () => {
    const span = buildSeededSpan();

    exported(span);

    expect(span.attributes).toMatchObject(SEEDED_SPAN_ATTRIBUTES);
    expect(span.events[0]?.attributes).toMatchObject(SEEDED_SPAN_ATTRIBUTES);
    expect(span.links[0]?.attributes).toEqual(SEEDED_SPAN_ATTRIBUTES);
  });

  it('should hand the result back and delegate shutdown and flush', async () => {
    const resultCallback = jest.fn();

    exporter.export([], resultCallback);
    await exporter.forceFlush();
    await exporter.shutdown();

    expect(resultCallback).toHaveBeenCalledWith({ code: 0 });
    expect(inner.forceFlush).toHaveBeenCalledTimes(1);
    expect(inner.shutdown).toHaveBeenCalledTimes(1);
  });
});
