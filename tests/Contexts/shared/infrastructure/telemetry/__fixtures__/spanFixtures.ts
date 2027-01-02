import { type Attributes, SpanKind, SpanStatusCode } from '@opentelemetry/api';
import { resourceFromAttributes } from '@opentelemetry/resources';
import type { ReadableSpan, SpanExporter } from '@opentelemetry/sdk-trace';
import type { Mock } from 'vitest';

type ExportArguments = Parameters<SpanExporter['export']>;
type ExportResult = Parameters<ExportArguments[1]>[0];

export const SENSITIVE_SPAN_ATTRIBUTES: Attributes = {
  'url.query': 'password=hunter2',
  'url.full': 'http://localhost/api?token=abc',
  'client.address': '203.0.113.7',
  'network.peer.address': '203.0.113.7',
  'user_agent.original': 'curl/8.0'
};

export const KEPT_SPAN_ATTRIBUTES: Attributes = {
  'url.path': '/api/v1/beds',
  'db.query.text': '{"find":"beds","filter":{"_id":"?"}}'
};

export const SPAN_CONTEXT = {
  traceId: '0af7651916cd43dd8448eb211c80319c',
  spanId: 'b7ad6b7169203331',
  traceFlags: 1
};

export const buildReadableSpan = (
  overrides: Partial<ReadableSpan> = {}
): ReadableSpan => ({
  name: 'GET /api/v1/beds',
  kind: SpanKind.SERVER,
  spanContext: () => SPAN_CONTEXT,
  startTime: [1_765_447_200, 0],
  endTime: [1_765_447_201, 0],
  duration: [1, 0],
  ended: true,
  status: { code: SpanStatusCode.ERROR, message: 'E11000 dup key' },
  attributes: { ...SENSITIVE_SPAN_ATTRIBUTES, ...KEPT_SPAN_ATTRIBUTES },
  links: [],
  events: [
    { name: 'exception', time: [1_765_447_200, 0] },
    { name: 'checkpoint', time: [1_765_447_200, 0] }
  ],
  resource: resourceFromAttributes({ 'service.name': 'agro-api' }),
  instrumentationScope: { name: 'agro' },
  droppedAttributesCount: 0,
  droppedEventsCount: 0,
  droppedLinksCount: 0,
  ...overrides
});

export type FakeSpanExporter = {
  export: Mock<(...args: ExportArguments) => void>;
  shutdown: Mock<() => Promise<void>>;
  forceFlush: Mock<() => Promise<void>>;
  answerWith: (result: ExportResult) => void;
};

export const buildFakeSpanExporter = (): FakeSpanExporter => {
  let nextResult: ExportResult = { code: 0 };

  return {
    export: vi.fn<(...args: ExportArguments) => void>(
      (_spans, resultCallback) => {
        resultCallback(nextResult);
      }
    ),
    shutdown: vi.fn<() => Promise<void>>(() => Promise.resolve()),
    forceFlush: vi.fn<() => Promise<void>>(() => Promise.resolve()),
    answerWith: (result) => {
      nextResult = result;
    }
  };
};

export const SEEDED_SPAN_ATTRIBUTES: Attributes = {
  'enduser.email': 'seeded.grower@example.com',
  'app.api_key': 'seeded-s3cret-value',
  'app.detail': 'duplicate seeded.grower@example.com',
  cell: 'u33dc0'
};

export const MASKED_SPAN_ATTRIBUTES: Attributes = {
  'enduser.email': '[REDACTED]',
  'app.api_key': '[REDACTED]',
  'app.detail': 'duplicate [REDACTED]',
  cell: 'u33dc'
};

export const buildSeededSpan = (): ReadableSpan =>
  buildReadableSpan({
    attributes: { ...SENSITIVE_SPAN_ATTRIBUTES, ...SEEDED_SPAN_ATTRIBUTES },
    events: [
      {
        name: 'checkpoint',
        time: [1_765_447_200, 0],
        attributes: { ...SENSITIVE_SPAN_ATTRIBUTES, ...SEEDED_SPAN_ATTRIBUTES }
      },
      { name: 'exception', time: [1_765_447_200, 0] }
    ],
    links: [
      {
        context: SPAN_CONTEXT,
        attributes: { ...SEEDED_SPAN_ATTRIBUTES }
      }
    ]
  });
