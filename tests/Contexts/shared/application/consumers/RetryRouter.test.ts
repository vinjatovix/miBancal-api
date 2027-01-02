import { v4 as uuidv4, v7 as uuidv7 } from 'uuid';
import type { Mock } from 'vitest';

import {
  type ConsumerFailureMetrics,
  ConsumerDispatchFailure,
  FailureClassifier,
  type KafkaDomainEventEnvelope,
  LAST_ERROR_MAX_LENGTH,
  type MessagePublisher,
  type OutboundMessage,
  RETRY_HEADER,
  RetryContext,
  RetryPolicy,
  RetryRouter
} from '../../../../../src/Contexts/shared/application/consumers/index.js';
import { InvalidArgumentException } from '../../../../../src/Contexts/shared/domain/errors/index.js';
import type { AppLogger } from '../../../../../src/Contexts/shared/plugins/index.js';
import { buildRetryConfig } from './retryConfig.fixture.js';

const MAIN_TOPIC = 'agro.domain.events';
const NOW = new Date('2026-11-17T10:00:00.000Z');

const buildEnvelope = (): KafkaDomainEventEnvelope => {
  const plantId = uuidv4();
  return {
    eventId: uuidv7(),
    eventName: 'plant.liked',
    aggregateId: plantId,
    occurredAt: NOW.toISOString(),
    payload: { plantId }
  };
};

class RecordingConsumerFailureMetrics implements ConsumerFailureMetrics {
  messageRetried =
    vi.fn<
      (...args: Parameters<ConsumerFailureMetrics['messageRetried']>) => void
    >();
  messageDeadLettered =
    vi.fn<
      (
        ...args: Parameters<ConsumerFailureMetrics['messageDeadLettered']>
      ) => void
    >();
}

const buildHarness = () => {
  const retry = buildRetryConfig();
  const send = vi
    .fn<(...args: [OutboundMessage]) => Promise<void>>()
    .mockResolvedValue(undefined);
  const ensureTopics = vi
    .fn<(...args: [string[]]) => Promise<void>>()
    .mockResolvedValue(undefined);
  const messagePublisher: MessagePublisher = { send, ensureTopics };
  const error =
    vi.fn<(...args: [string, unknown, Record<string, unknown>?]) => void>();
  const logger: AppLogger = {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error
  };
  const consumerFailureMetrics = new RecordingConsumerFailureMetrics();
  const router = new RetryRouter({
    messagePublisher,
    retryPolicy: new RetryPolicy({ retry }),
    failureClassifier: new FailureClassifier(),
    retryContext: new RetryContext({ retry }),
    logger,
    consumerFailureMetrics
  });
  return { router, send, error, consumerFailureMetrics };
};

const retryableFailure = (): ConsumerDispatchFailure =>
  new ConsumerDispatchFailure([
    { consumer: 'plant-likes-counter', error: new Error('mongo timeout') }
  ]);

const nonRetryableFailure = (): ConsumerDispatchFailure =>
  new ConsumerDispatchFailure([
    {
      consumer: 'plant-likes-counter',
      error: new InvalidArgumentException('bad')
    }
  ]);

type RouteInputOverrides = Partial<Parameters<RetryRouter['route']>[0]>;

const buildRouteInput = (
  envelope: KafkaDomainEventEnvelope,
  overrides: RouteInputOverrides = {}
): Parameters<RetryRouter['route']>[0] => ({
  sourceTopic: MAIN_TOPIC,
  key: envelope.aggregateId,
  value: Buffer.from('{}'),
  headers: {},
  attempt: 0,
  corrupt: false,
  failure: retryableFailure(),
  envelope,
  now: NOW,
  ...overrides
});

describe('RetryRouter', () => {
  it('republishes a fresh retryable failure to retry.5s with attempt 1 and unchanged value', async () => {
    const { router, send } = buildHarness();
    const envelope = buildEnvelope();
    const value = Buffer.from(JSON.stringify(envelope));

    const outcome = await router.route({
      sourceTopic: MAIN_TOPIC,
      key: envelope.aggregateId,
      value,
      headers: {},
      attempt: 0,
      corrupt: false,
      failure: retryableFailure(),
      envelope,
      now: NOW
    });

    expect(outcome).toEqual({ kind: 'republished' });
    expect(send).toHaveBeenCalledTimes(1);
    const sent = send.mock.calls[0]?.[0];
    expect(sent?.topic).toBe('agro.domain.events.retry.5s');
    expect(sent?.key).toBe(envelope.aggregateId);
    expect(sent?.value).toBe(value);
    expect(sent?.headers[RETRY_HEADER.attempt]).toBe('1');
    expect(sent?.headers[RETRY_HEADER.enqueuedAt]).toBe(NOW.toISOString());
    expect(sent?.headers[RETRY_HEADER.failingConsumers]).toBe(
      'plant-likes-counter'
    );
  });

  it('rethrows when the publish rejects and yields no resolving outcome', async () => {
    const { router, send } = buildHarness();
    send.mockRejectedValueOnce(new Error('broker down'));
    const envelope = buildEnvelope();

    await expect(
      router.route({
        sourceTopic: MAIN_TOPIC,
        key: envelope.aggregateId,
        value: Buffer.from('{}'),
        headers: {},
        attempt: 0,
        corrupt: false,
        failure: retryableFailure(),
        envelope,
        now: NOW
      })
    ).rejects.toThrow('broker down');
  });

  it('dead-letters at maxRetries with metadata and exactly one marker alert', async () => {
    const { router, send, error } = buildHarness();
    const envelope = buildEnvelope();

    const outcome = await router.route({
      sourceTopic: 'agro.domain.events.retry.5m',
      key: envelope.aggregateId,
      value: Buffer.from('{}'),
      headers: {},
      attempt: 3,
      corrupt: false,
      failure: retryableFailure(),
      envelope,
      now: NOW
    });

    expect(outcome).toEqual({ kind: 'dead-lettered' });
    const sent = send.mock.calls[0]?.[0];
    expect(sent?.topic).toBe('agro.domain.events.dlq');
    expect(sent?.headers[RETRY_HEADER.attempt]).toBe('3');
    expect(sent?.headers[RETRY_HEADER.deadLetteredAt]).toBe(NOW.toISOString());
    expect(sent?.headers[RETRY_HEADER.failingConsumers]).toBe(
      'plant-likes-counter'
    );
    expect(error).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith(
      'Domain event dead-lettered',
      undefined,
      expect.objectContaining({
        event: 'domain-event.dead-lettered',
        eventId: envelope.eventId,
        eventName: envelope.eventName,
        attempt: 3,
        failingConsumers: ['plant-likes-counter'],
        deadLetteredAt: NOW.toISOString()
      })
    );
  });

  it('adds causationId to Domain event dead-lettered meta fields when envelope carries one', async () => {
    const { router, error } = buildHarness();
    const causationId = uuidv7();
    const envelope = { ...buildEnvelope(), causationId };

    await router.route({
      sourceTopic: 'agro.domain.events.retry.5m',
      key: envelope.aggregateId,
      value: Buffer.from('{}'),
      headers: {},
      attempt: 3,
      corrupt: false,
      failure: retryableFailure(),
      envelope,
      now: NOW
    });

    expect(error).toHaveBeenCalledWith(
      'Domain event dead-lettered',
      undefined,
      expect.objectContaining({
        eventId: envelope.eventId,
        causationId
      })
    );
  });

  it('omits causationId from Domain event dead-lettered meta fields when envelope lacks one', async () => {
    const { router, error } = buildHarness();
    const envelope = buildEnvelope();

    await router.route({
      sourceTopic: 'agro.domain.events.retry.5m',
      key: envelope.aggregateId,
      value: Buffer.from('{}'),
      headers: {},
      attempt: 3,
      corrupt: false,
      failure: retryableFailure(),
      envelope,
      now: NOW
    });

    const errorCalls = (
      error as Mock<
        (...args: [string, unknown, Record<string, unknown>]) => void
      >
    ).mock.calls;
    const meta = errorCalls[0]?.[2];
    expect(meta && 'causationId' in meta).toBe(false);
  });

  it('dead-letters an all-non-retryable failure directly without a retry level', async () => {
    const { router, send } = buildHarness();
    const envelope = buildEnvelope();
    const failure = new ConsumerDispatchFailure([
      {
        consumer: 'plant-likes-counter',
        error: new InvalidArgumentException('bad')
      }
    ]);

    const outcome = await router.route({
      sourceTopic: MAIN_TOPIC,
      key: envelope.aggregateId,
      value: Buffer.from('{}'),
      headers: {},
      attempt: 0,
      corrupt: false,
      failure,
      envelope,
      now: NOW
    });

    expect(outcome).toEqual({ kind: 'dead-lettered' });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ topic: 'agro.domain.events.dlq' })
    );
  });

  it('dead-letters a corrupt attempt count', async () => {
    const { router, send, error } = buildHarness();
    const envelope = buildEnvelope();

    const outcome = await router.route({
      sourceTopic: 'agro.domain.events.retry.5s',
      key: envelope.aggregateId,
      value: Buffer.from('{}'),
      headers: {},
      attempt: 0,
      corrupt: true,
      envelope,
      now: NOW
    });

    expect(outcome).toEqual({ kind: 'dead-lettered' });
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ topic: 'agro.domain.events.dlq' })
    );
    expect(error).toHaveBeenCalledTimes(1);
  });

  it('caps the last-error summary to error name and short message', async () => {
    const { router, send, error } = buildHarness();
    const envelope = buildEnvelope();
    const failure = new ConsumerDispatchFailure([
      {
        consumer: 'plant-likes-counter',
        error: new InvalidArgumentException('z'.repeat(1000))
      }
    ]);

    await router.route({
      sourceTopic: MAIN_TOPIC,
      key: envelope.aggregateId,
      value: Buffer.from('{}'),
      headers: {},
      attempt: 0,
      corrupt: false,
      failure,
      envelope,
      now: NOW
    });

    const sentHeaders = send.mock.calls[0]?.[0].headers ?? {};
    const lastError = sentHeaders[RETRY_HEADER.lastError] ?? '';
    expect(lastError).toHaveLength(LAST_ERROR_MAX_LENGTH);
    expect(lastError.startsWith('InvalidArgumentException:')).toBe(true);
    const loggedMeta = error.mock.calls[0]?.[2] as {
      lastError: string;
    };
    expect(loggedMeta.lastError).toHaveLength(LAST_ERROR_MAX_LENGTH);
  });

  describe('counting where failed messages go', () => {
    it('counts a retryable failure as a retry at the first level', async () => {
      const { router, consumerFailureMetrics } = buildHarness();
      const envelope = buildEnvelope();

      await router.route(buildRouteInput(envelope));

      expect(consumerFailureMetrics.messageRetried).toHaveBeenCalledTimes(1);
      expect(consumerFailureMetrics.messageRetried).toHaveBeenCalledWith({
        eventName: envelope.eventName,
        level: '5s'
      });
      expect(consumerFailureMetrics.messageDeadLettered).not.toHaveBeenCalled();
    });

    it('counts a message whose retries ran out as dead-lettered for exhaustion', async () => {
      const { router, consumerFailureMetrics } = buildHarness();
      const envelope = buildEnvelope();

      await router.route(buildRouteInput(envelope, { attempt: 3 }));

      expect(consumerFailureMetrics.messageDeadLettered).toHaveBeenCalledWith({
        eventName: envelope.eventName,
        reason: 'exhausted'
      });
      expect(consumerFailureMetrics.messageRetried).not.toHaveBeenCalled();
    });

    it('counts a message every consumer rejected for good as dead-lettered as non-retryable', async () => {
      const { router, consumerFailureMetrics } = buildHarness();
      const envelope = buildEnvelope();

      await router.route(
        buildRouteInput(envelope, { failure: nonRetryableFailure() })
      );

      expect(consumerFailureMetrics.messageDeadLettered).toHaveBeenCalledWith({
        eventName: envelope.eventName,
        reason: 'non-retryable'
      });
    });

    it('counts a message with a corrupt retry header as dead-lettered as corrupt, even when it also failed for good', async () => {
      const { router, consumerFailureMetrics } = buildHarness();
      const envelope = buildEnvelope();

      await router.route(
        buildRouteInput(envelope, {
          corrupt: true,
          failure: nonRetryableFailure()
        })
      );

      expect(consumerFailureMetrics.messageDeadLettered).toHaveBeenCalledTimes(
        1
      );
      expect(consumerFailureMetrics.messageDeadLettered).toHaveBeenCalledWith({
        eventName: envelope.eventName,
        reason: 'corrupt'
      });
    });

    it.each([
      ['a retry', {}],
      ['a dead letter', { attempt: 3 }]
    ])(
      'counts %s only once the broker acknowledged it',
      async (_case, overrides) => {
        const { router, send, consumerFailureMetrics } = buildHarness();
        const counted = [
          consumerFailureMetrics.messageRetried,
          consumerFailureMetrics.messageDeadLettered
        ];
        let countedBeforeAcknowledged = true;
        send.mockImplementationOnce(() => {
          countedBeforeAcknowledged = counted.some(
            (count) => count.mock.calls.length > 0
          );
          return Promise.resolve();
        });

        await router.route(buildRouteInput(buildEnvelope(), overrides));

        expect(countedBeforeAcknowledged).toBe(false);
        expect(
          counted.reduce((total, count) => total + count.mock.calls.length, 0)
        ).toBe(1);
      }
    );

    it.each([
      ['a retry', {}],
      ['a dead letter', { attempt: 3 }]
    ])(
      'counts nothing when the broker refuses %s',
      async (_case, overrides) => {
        const { router, send, consumerFailureMetrics } = buildHarness();
        const brokerDown = new TypeError('broker down');
        send.mockRejectedValueOnce(brokerDown);

        await expect(
          router.route(buildRouteInput(buildEnvelope(), overrides))
        ).rejects.toBe(brokerDown);

        expect(consumerFailureMetrics.messageRetried).not.toHaveBeenCalled();
        expect(
          consumerFailureMetrics.messageDeadLettered
        ).not.toHaveBeenCalled();
      }
    );
  });
});
