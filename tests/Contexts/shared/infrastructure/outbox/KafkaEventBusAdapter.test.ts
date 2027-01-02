import { SpanKind, SpanStatusCode } from '@opentelemetry/api';
import { KafkaJSConnectionError, KafkaJSError } from 'kafkajs';

import {
  EventRefusedError,
  type OutboxRecord
} from '../../../../../src/Contexts/shared/application/outbox/index.js';
import {
  KafkaEventBusAdapter,
  type KafkaForwarderConfig
} from '../../../../../src/Contexts/shared/infrastructure/outbox/index.js';
import type { AppLogger } from '../../../../../src/Contexts/shared/plugins/logger.plugin.js';
import {
  startTestTracing,
  type TestTracing
} from '../telemetry/__fixtures__/testTracing.js';

const buildLogger = (): AppLogger => ({
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn()
});

const CONFIG: KafkaForwarderConfig = {
  topic: 'agro.domain.events',
  acks: 'all',
  topicPartitions: 6,
  replicationFactor: 1
};

const buildProducer = () => ({
  connect: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
  disconnect: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
  send: vi.fn<(...args: [unknown]) => Promise<unknown>>().mockResolvedValue([])
});

const buildAdmin = () => ({
  connect: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
  disconnect: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
  listTopics: vi.fn<() => Promise<string[]>>().mockResolvedValue([]),
  createTopics: vi
    .fn<(...args: [unknown]) => Promise<boolean>>()
    .mockResolvedValue(true),
  fetchTopicMetadata: vi
    .fn<(...args: [unknown]) => Promise<unknown>>()
    .mockResolvedValue({ topics: [] })
});

const buildAdapter = (
  producer: ReturnType<typeof buildProducer>,
  admin: ReturnType<typeof buildAdmin>,
  config: KafkaForwarderConfig = CONFIG
): KafkaEventBusAdapter =>
  new KafkaEventBusAdapter({
    kafkaProducer: producer,
    kafkaAdmin: admin,
    kafkaConfig: config,
    logger: buildLogger()
  });

const record = (overrides: Partial<OutboxRecord> = {}): OutboxRecord => ({
  eventId: '0193a000-0000-7000-8000-000000000001',
  eventName: 'bed.deleted',
  aggregateId: 'aggregate-7',
  occurredAt: new Date('2026-11-15T10:00:00.000Z'),
  payload: { bedId: 'bed-9' },
  createdAt: new Date('2026-11-15T10:00:01.000Z'),
  ...overrides
});

describe('KafkaEventBusAdapter', () => {
  describe('forward', () => {
    it('publishes to the configured topic with the derived key and unaltered value', async () => {
      const producer = buildProducer();
      const adapter = buildAdapter(producer, buildAdmin());

      await adapter.forward(record());

      expect(producer.send).toHaveBeenCalledTimes(1);
      const sent = producer.send.mock.calls[0]?.[0] as {
        topic: string;
        acks: number;
        messages: { key: string; value: string }[];
      };
      expect(sent.topic).toBe('agro.domain.events');
      expect(sent.acks).toBe(-1);
      expect(sent.messages[0]?.key).toBe('bed-9');
      expect(JSON.parse(sent.messages[0]?.value ?? '{}')).toEqual({
        eventId: '0193a000-0000-7000-8000-000000000001',
        eventName: 'bed.deleted',
        aggregateId: 'aggregate-7',
        occurredAt: '2026-11-15T10:00:00.000Z',
        payload: { bedId: 'bed-9' }
      });
    });

    it('resolves only after the producer acknowledges durable receipt', async () => {
      const producer = buildProducer();
      let releaseAck!: () => void;
      const ack = new Promise<unknown>((resolve) => {
        releaseAck = () => resolve([]);
      });
      producer.send.mockReturnValue(ack);
      const adapter = buildAdapter(producer, buildAdmin());

      let resolved = false;
      const forwarded = adapter.forward(record()).then(() => {
        resolved = true;
      });

      await Promise.resolve();
      expect(resolved).toBe(false);

      releaseAck();
      await forwarded;
      expect(resolved).toBe(true);
    });

    it('carries causationId in message value when the record has it', async () => {
      const producer = buildProducer();
      const adapter = buildAdapter(producer, buildAdmin());

      await adapter.forward(
        record({ causationId: '0193a000-0000-7000-8000-000000000088' })
      );

      const sent = producer.send.mock.calls[0]?.[0] as {
        messages: { value: string }[];
      };
      const parsed = JSON.parse(sent.messages[0]?.value ?? '{}') as Record<
        string,
        unknown
      >;
      expect(parsed.causationId).toBe('0193a000-0000-7000-8000-000000000088');
    });

    it('has no causationId key in message value when the record does not have it', async () => {
      const producer = buildProducer();
      const adapter = buildAdapter(producer, buildAdmin());

      await adapter.forward(record());

      const sent = producer.send.mock.calls[0]?.[0] as {
        messages: { value: string }[];
      };
      const parsed = JSON.parse(sent.messages[0]?.value ?? '{}') as Record<
        string,
        unknown
      >;
      expect('causationId' in parsed).toBe(false);
    });

    it('rejects when the producer fails to publish', async () => {
      const producer = buildProducer();
      producer.send.mockRejectedValue(
        new KafkaJSConnectionError('broker unavailable')
      );
      const adapter = buildAdapter(producer, buildAdmin());

      await expect(adapter.forward(record())).rejects.toThrow(
        'broker unavailable'
      );
    });

    it('maps acks "0" and "1" to their numeric levels', async () => {
      const producerZero = buildProducer();
      await buildAdapter(producerZero, buildAdmin(), {
        ...CONFIG,
        acks: '0'
      }).forward(record());
      expect(
        (producerZero.send.mock.calls[0]?.[0] as { acks: number }).acks
      ).toBe(0);

      const producerOne = buildProducer();
      await buildAdapter(producerOne, buildAdmin(), {
        ...CONFIG,
        acks: '1'
      }).forward(record());
      expect(
        (producerOne.send.mock.calls[0]?.[0] as { acks: number }).acks
      ).toBe(1);
    });
  });

  describe('tracing', () => {
    const TRACE_ID = '0af7651916cd43dd8448eb211c80319c';
    const PARENT_SPAN_ID = 'b7ad6b7169203331';
    const traceContext = {
      traceparent: `00-${TRACE_ID}-${PARENT_SPAN_ID}-01`
    };

    const sentHeaders = (
      producer: ReturnType<typeof buildProducer>
    ): Record<string, string> | undefined =>
      (
        producer.send.mock.calls[0]?.[0] as {
          messages: { headers?: Record<string, string> }[];
        }
      ).messages[0]?.headers;

    describe('when tracing is on', () => {
      let tracing: TestTracing;

      beforeEach(() => {
        tracing = startTestTracing();
      });

      afterEach(async () => {
        await tracing.shutdown();
      });

      it('publishes inside a producer span that continues the stored trace', async () => {
        const producer = buildProducer();

        await buildAdapter(producer, buildAdmin()).forward(
          record({ traceContext })
        );

        const [span] = tracing.finishedSpans();
        expect(span?.name).toBe('send agro.domain.events');
        expect(span?.kind).toBe(SpanKind.PRODUCER);
        expect(span?.spanContext().traceId).toBe(TRACE_ID);
        expect(span?.parentSpanContext?.spanId).toBe(PARENT_SPAN_ID);
        expect(span?.attributes).toEqual({
          'messaging.operation.name': 'send',
          'messaging.operation.type': 'send',
          'messaging.system': 'kafka',
          'messaging.destination.name': 'agro.domain.events',
          'messaging.message.id': '0193a000-0000-7000-8000-000000000001',
          'agro.event.name': 'bed.deleted'
        });
        expect(sentHeaders(producer)?.traceparent).toBe(
          `00-${TRACE_ID}-${span?.spanContext().spanId}-01`
        );
      });

      it('starts a new trace for a record without a stored context', async () => {
        const producer = buildProducer();

        await buildAdapter(producer, buildAdmin()).forward(record());

        const [span] = tracing.finishedSpans();
        expect(span?.parentSpanContext).toBeUndefined();
        expect(sentHeaders(producer)?.traceparent).toContain(
          span?.spanContext().traceId
        );
      });

      it('marks the span as failed and still rejects when the send fails', async () => {
        const producer = buildProducer();
        producer.send.mockRejectedValue(
          new KafkaJSConnectionError('broker unavailable')
        );

        await expect(
          buildAdapter(producer, buildAdmin()).forward(record())
        ).rejects.toThrow('broker unavailable');

        expect(tracing.finishedSpans()[0]?.status.code).toBe(
          SpanStatusCode.ERROR
        );
      });
    });

    it('adds no trace header while tracing is off', async () => {
      const producer = buildProducer();

      await buildAdapter(producer, buildAdmin()).forward(
        record({ traceContext })
      );

      expect(sentHeaders(producer)).toEqual({});
    });
  });

  describe('connect', () => {
    it('connects the producer and creates the absent topic with configured partitions and replication factor', async () => {
      const producer = buildProducer();
      const admin = buildAdmin();
      const adapter = buildAdapter(producer, admin, {
        ...CONFIG,
        replicationFactor: 3
      });

      await adapter.connect();

      expect(producer.connect).toHaveBeenCalledTimes(1);
      expect(admin.listTopics).toHaveBeenCalledTimes(1);
      expect(admin.createTopics).toHaveBeenCalledWith({
        topics: [
          {
            topic: 'agro.domain.events',
            numPartitions: 6,
            replicationFactor: 3
          }
        ]
      });
      expect(admin.disconnect).toHaveBeenCalledTimes(1);
    });

    it('skips creation when the topic already exists', async () => {
      const admin = buildAdmin();
      admin.listTopics.mockResolvedValue(['agro.domain.events']);
      const adapter = buildAdapter(buildProducer(), admin);

      await expect(adapter.connect()).resolves.toBeUndefined();
      expect(admin.createTopics).not.toHaveBeenCalled();
      expect(admin.disconnect).toHaveBeenCalledTimes(1);
    });

    it('never blocks startup when topic administration is denied', async () => {
      const producer = buildProducer();
      const admin = buildAdmin();
      admin.createTopics.mockRejectedValue(
        new Error('TOPIC_AUTHORIZATION_FAILED')
      );
      const adapter = buildAdapter(producer, admin);

      await expect(adapter.connect()).resolves.toBeUndefined();
      expect(producer.connect).toHaveBeenCalledTimes(1);
      expect(admin.disconnect).toHaveBeenCalledTimes(1);
    });
  });

  describe('disconnect', () => {
    it('disconnects the producer', async () => {
      const producer = buildProducer();
      const adapter = buildAdapter(producer, buildAdmin());

      await adapter.disconnect();

      expect(producer.disconnect).toHaveBeenCalledTimes(1);
    });
  });

  describe('failure of a send', () => {
    const protocolError = (type: string): Error =>
      Object.assign(new KafkaJSError(type), { type });

    const wrapped = (cause: Error): Error =>
      new TypeError('retries exceeded', { cause });

    const failSendWith = (error: Error) => {
      const producer = buildProducer();
      producer.send.mockRejectedValue(error);
      const admin = buildAdmin();

      return { adapter: buildAdapter(producer, admin), admin };
    };

    it.each([
      'MESSAGE_TOO_LARGE',
      'RECORD_LIST_TOO_LARGE',
      'INVALID_RECORD',
      'INVALID_TIMESTAMP'
    ])('counts %s as a refusal of the event', async (type) => {
      for (const error of [protocolError(type), wrapped(protocolError(type))]) {
        const { adapter, admin } = failSendWith(error);

        const failure = await adapter
          .forward(record())
          .catch((err: unknown) => err);

        expect(failure).toBeInstanceOf(EventRefusedError);
        expect(failure).toMatchObject({
          eventId: record().eventId,
          cause: error
        });
        expect(admin.connect).not.toHaveBeenCalled();
      }
    });

    it('counts a payload that cannot be serialized as a refusal, without sending', async () => {
      const producer = buildProducer();
      const adapter = buildAdapter(producer, buildAdmin());
      const payload: Record<string, unknown> = {};
      payload.self = payload;

      await expect(adapter.forward(record({ payload }))).rejects.toBeInstanceOf(
        EventRefusedError
      );

      expect(producer.send).not.toHaveBeenCalled();
    });

    it('keeps a connection error as an unavailable broker without asking it', async () => {
      const connectionError = new KafkaJSConnectionError('socket closed');
      for (const error of [connectionError, wrapped(connectionError)]) {
        const { adapter, admin } = failSendWith(error);

        await expect(adapter.forward(record())).rejects.toBe(error);

        expect(admin.connect).not.toHaveBeenCalled();
      }
    });

    it('counts any other error as a refusal when the broker answers', async () => {
      const { adapter, admin } = failSendWith(
        protocolError('TOPIC_AUTHORIZATION_FAILED')
      );

      await expect(adapter.forward(record())).rejects.toBeInstanceOf(
        EventRefusedError
      );

      expect(admin.fetchTopicMetadata).toHaveBeenCalledWith({
        topics: ['agro.domain.events']
      });
      expect(admin.disconnect).toHaveBeenCalledTimes(1);
    });

    it.each(['connect', 'fetchTopicMetadata'] as const)(
      'keeps any other error as an unavailable broker when its %s fails',
      async (step) => {
        const error = protocolError('REQUEST_TIMED_OUT');
        const { adapter, admin } = failSendWith(error);
        admin[step].mockRejectedValue(new TypeError('no answer'));

        await expect(adapter.forward(record())).rejects.toBe(error);

        expect(admin.disconnect).toHaveBeenCalledTimes(1);
      }
    );

    it('shares one question to the broker between two failures at once', async () => {
      const { adapter, admin } = failSendWith(protocolError('UNKNOWN'));

      const failures = await Promise.allSettled([
        adapter.forward(record({ eventId: 'event-1' })),
        adapter.forward(record({ eventId: 'event-2' }))
      ]);

      expect(failures).toEqual([
        {
          status: 'rejected',
          reason: expect.objectContaining({ eventId: 'event-1' }) as unknown
        },
        {
          status: 'rejected',
          reason: expect.objectContaining({ eventId: 'event-2' }) as unknown
        }
      ]);
      expect(admin.connect).toHaveBeenCalledTimes(1);
      expect(admin.disconnect).toHaveBeenCalledTimes(1);

      await expect(adapter.forward(record())).rejects.toBeInstanceOf(
        EventRefusedError
      );
      expect(admin.connect).toHaveBeenCalledTimes(2);
    });
  });
});
