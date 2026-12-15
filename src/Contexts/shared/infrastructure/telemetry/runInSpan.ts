import {
  type Attributes,
  context,
  type Context,
  type Span,
  type SpanKind,
  SpanStatusCode,
  trace
} from '@opentelemetry/api';

export type SpanDefinition = {
  name: string;
  kind: SpanKind;
  attributes: Attributes;
  parent?: Context;
};

const TRACER_NAME = 'agro-back';
// The OpenTelemetry conventions name this value for an error without a type.
const UNTYPED_ERROR = '_OTHER';

// Messages can quote stored values, so a span carries the type of an error only.
const markFailed = (span: Span, error: unknown): void => {
  span.setStatus({ code: SpanStatusCode.ERROR });
  span.setAttribute(
    'error.type',
    error instanceof Error ? error.name : UNTYPED_ERROR
  );
};

export const markActiveSpanFailed = (error: unknown): void => {
  const span = trace.getActiveSpan();
  if (span) markFailed(span, error);
};

export const runInSpan = <T>(
  { name, kind, attributes, parent }: SpanDefinition,
  operation: () => Promise<T>
): Promise<T> =>
  trace
    .getTracer(TRACER_NAME)
    .startActiveSpan(
      name,
      { kind, attributes },
      parent ?? context.active(),
      async (span) => {
        try {
          return await operation();
        } catch (error) {
          markFailed(span, error);
          throw error;
        } finally {
          span.end();
        }
      }
    );
