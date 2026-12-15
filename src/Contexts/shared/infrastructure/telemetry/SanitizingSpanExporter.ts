import type { Attributes } from '@opentelemetry/api';
import type { ReadableSpan, SpanExporter } from '@opentelemetry/sdk-trace';

import { maskAttributes } from '../../plugins/masking/maskValue.js';

type ExportResultCallback = Parameters<SpanExporter['export']>[1];

// Query strings and error messages can hold credentials or stored values; the
// address and the user agent identify a person.
const EXCLUDED_ATTRIBUTES: ReadonlySet<string> = new Set([
  'url.query',
  'url.full',
  'client.address',
  'network.peer.address',
  'user_agent.original'
]);

const EXCEPTION_EVENT = 'exception';

const cleanAttributes = (attributes: Attributes): Attributes =>
  maskAttributes(
    Object.fromEntries(
      Object.entries(attributes).filter(
        ([name]) => !EXCLUDED_ATTRIBUTES.has(name)
      )
    )
  );

const withCleanAttributes = <T extends { attributes?: Attributes }>(
  record: T
): T =>
  record.attributes
    ? { ...record, attributes: cleanAttributes(record.attributes) }
    : record;

// Built field by field: spreading a span would lose `spanContext`, which the
// SDK declares on its prototype.
const sanitize = (span: ReadableSpan): ReadableSpan => ({
  name: span.name,
  kind: span.kind,
  spanContext: () => span.spanContext(),
  ...(span.parentSpanContext
    ? { parentSpanContext: span.parentSpanContext }
    : {}),
  startTime: span.startTime,
  endTime: span.endTime,
  duration: span.duration,
  ended: span.ended,
  status: { code: span.status.code },
  attributes: cleanAttributes(span.attributes),
  links: span.links.map(withCleanAttributes),
  events: span.events
    .filter(({ name }) => name !== EXCEPTION_EVENT)
    .map(withCleanAttributes),
  resource: span.resource,
  instrumentationScope: span.instrumentationScope,
  droppedAttributesCount: span.droppedAttributesCount,
  droppedEventsCount: span.droppedEventsCount,
  droppedLinksCount: span.droppedLinksCount
});

export class SanitizingSpanExporter implements SpanExporter {
  constructor(private readonly inner: SpanExporter) {}

  export(spans: ReadableSpan[], resultCallback: ExportResultCallback): void {
    this.inner.export(spans.map(sanitize), resultCallback);
  }

  shutdown(): Promise<void> {
    return this.inner.shutdown();
  }

  forceFlush(): Promise<void> {
    return this.inner.forceFlush?.() ?? Promise.resolve();
  }
}
