import { v7 as uuidv7 } from 'uuid';
import type { Mock } from 'vitest';

import {
  type AppliedLogContext,
  IdempotentDomainEventConsumer,
  type IdempotentDomainEventConsumerDependencies,
  type KafkaDomainEventEnvelope
} from '../../../../../src/Contexts/shared/application/consumers/index.js';
import type { UnitOfWork } from '../../../../../src/Contexts/shared/application/interfaces/index.js';
import {
  DomainConcurrentModificationException,
  DomainConflictException,
  InvalidArgumentException
} from '../../../../../src/Contexts/shared/domain/errors/index.js';
import {
  EventAlreadyClaimedException,
  type ProcessedEventsRepository
} from '../../../../../src/Contexts/shared/domain/events/index.js';
import type { AppLogger } from '../../../../../src/Contexts/shared/plugins/index.js';

type RecordingInput = { target: string };

type RecordingConsumerHooks = {
  interpret?: (envelope: KafkaDomainEventEnvelope) => RecordingInput;
  apply?: (
    input: RecordingInput,
    envelope: KafkaDomainEventEnvelope
  ) => Promise<AppliedLogContext>;
};

class RecordingConsumer extends IdempotentDomainEventConsumer<RecordingInput> {
  public readonly name = 'recording-consumer';
  public readonly eventNames: ReadonlySet<string> = new Set(['thing.happened']);

  private readonly interpretHook: (
    envelope: KafkaDomainEventEnvelope
  ) => RecordingInput;
  private readonly applyHook: (
    input: RecordingInput,
    envelope: KafkaDomainEventEnvelope
  ) => Promise<AppliedLogContext>;

  constructor(
    deps: IdempotentDomainEventConsumerDependencies,
    hooks: RecordingConsumerHooks = {}
  ) {
    super(deps);
    this.interpretHook =
      hooks.interpret ??
      ((envelope) => ({
        target:
          typeof envelope.payload.target === 'string'
            ? envelope.payload.target
            : envelope.aggregateId
      }));
    this.applyHook = hooks.apply ?? (() => Promise.resolve({}));
  }

  protected interpret(envelope: KafkaDomainEventEnvelope): RecordingInput {
    return this.interpretHook(envelope);
  }

  protected async apply(
    input: RecordingInput,
    envelope: KafkaDomainEventEnvelope
  ): Promise<AppliedLogContext> {
    return this.applyHook(input, envelope);
  }
}

describe('IdempotentDomainEventConsumer', () => {
  const claim = vi.fn<(...args: [string, string, Date?]) => Promise<void>>();
  const has = vi.fn<(...args: [string, string]) => Promise<boolean>>();
  const run = vi.fn();
  const logger: AppLogger = {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn()
  };

  const createConsumer = (
    hooks: RecordingConsumerHooks = {}
  ): RecordingConsumer => {
    const processedEventsRepository: ProcessedEventsRepository = {
      claim,
      has,
      count: vi.fn().mockResolvedValue(0),
      claimAll: vi.fn(),
      hasAll: vi.fn(),
      findClaimed: vi.fn(),
      claimTtlSeconds: vi.fn()
    };
    const unitOfWork: UnitOfWork = { run };

    return new RecordingConsumer(
      {
        processedEventsRepository,
        unitOfWork,
        logger
      },
      hooks
    );
  };

  const createEnvelope = (
    eventName = 'thing.happened',
    payload: Record<string, unknown> = {}
  ): KafkaDomainEventEnvelope => ({
    eventId: uuidv7(),
    eventName,
    aggregateId: uuidv7(),
    occurredAt: '2026-11-18T12:00:00.000Z',
    payload
  });

  beforeEach(() => {
    vi.clearAllMocks();
    claim.mockResolvedValue(undefined);
    has.mockResolvedValue(false);
    run.mockImplementation((operation: () => Promise<unknown>) => operation());
  });

  it('ignores an event it does not handle', async () => {
    const consumer = createConsumer();
    const envelope = createEnvelope('unrelated.event');

    await consumer.handle(envelope);

    expect(logger.debug).toHaveBeenCalledTimes(1);
    expect(logger.debug).toHaveBeenCalledWith(
      'Domain event ignored by consumer',
      {
        eventId: envelope.eventId,
        eventName: envelope.eventName
      }
    );
    expect(has).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
  });

  it('skips a known duplicate before opening a transaction', async () => {
    has.mockResolvedValue(true);
    const interpret = vi.fn();
    const apply = vi.fn();
    const consumer = createConsumer({ interpret, apply });
    const envelope = createEnvelope();

    await consumer.handle(envelope);

    expect(logger.info).toHaveBeenCalledTimes(1);
    expect(logger.info).toHaveBeenCalledWith('Duplicate domain event skipped', {
      eventId: envelope.eventId,
      eventName: envelope.eventName,
      aggregateId: envelope.aggregateId
    });
    expect(interpret).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();
  });

  it('interprets the payload after the duplicate check and before the transaction', async () => {
    const interpret = vi.fn((envelope: KafkaDomainEventEnvelope) => ({
      target: `interpreted-${envelope.aggregateId}`
    }));
    const apply = vi.fn().mockResolvedValue({});
    const consumer = createConsumer({ interpret, apply });
    const envelope = createEnvelope();

    await consumer.handle(envelope);

    expect(interpret).toHaveBeenCalledWith(envelope);
    expect(apply).toHaveBeenCalledWith(
      { target: `interpreted-${envelope.aggregateId}` },
      envelope
    );
    expect(has.mock.invocationCallOrder[0] ?? 0).toBeLessThan(
      interpret.mock.invocationCallOrder[0] ?? 0
    );
    expect(interpret.mock.invocationCallOrder[0] ?? 0).toBeLessThan(
      run.mock.invocationCallOrder[0] ?? 0
    );
  });

  it('rejects a payload it cannot interpret without opening a transaction', async () => {
    const interpretError = new InvalidArgumentException(
      'Malformed payload for test event'
    );
    const interpret = vi.fn(() => {
      throw interpretError;
    });
    const consumer = createConsumer({ interpret });
    const envelope = createEnvelope();

    await expect(consumer.handle(envelope)).rejects.toThrow(interpretError);

    expect(run).not.toHaveBeenCalled();
    expect(claim).not.toHaveBeenCalled();
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('claims the event and applies the effect inside one unit of work', async () => {
    let claimedInsideRun = false;
    let appliedInsideRun = false;
    let runCallCount = 0;

    run.mockImplementation(async (operation: () => Promise<unknown>) => {
      runCallCount++;
      return operation();
    });

    const apply = vi.fn(() => {
      appliedInsideRun = runCallCount === 1;
      return Promise.resolve({});
    });

    claim.mockImplementation(() => {
      claimedInsideRun = runCallCount === 1;
      return Promise.resolve();
    });

    const consumer = createConsumer({ apply });
    const envelope = createEnvelope();

    await consumer.handle(envelope);

    expect(run).toHaveBeenCalledTimes(1);
    expect(claimedInsideRun).toBe(true);
    expect(appliedInsideRun).toBe(true);
  });

  it('stamps the claim at processing time', async () => {
    const consumer = createConsumer();
    const envelope = createEnvelope();

    await consumer.handle(envelope);

    expect(claim).toHaveBeenCalledTimes(1);
    expect(claim).toHaveBeenCalledWith('recording-consumer', envelope.eventId);
  });

  it('logs the applied event with its identity and the context the effect reports', async () => {
    const apply = vi.fn().mockResolvedValue({ removed: 2 });
    const consumer = createConsumer({ apply });
    const envelope = createEnvelope();

    await consumer.handle(envelope);

    expect(logger.info).toHaveBeenCalledWith('Domain event applied', {
      removed: 2,
      eventId: envelope.eventId,
      eventName: envelope.eventName,
      aggregateId: envelope.aggregateId
    });
  });

  it('keeps the event identity in the applied log even when the effect reports the same keys', async () => {
    const apply = vi.fn().mockResolvedValue({ eventId: 'spoofed' });
    const consumer = createConsumer({ apply });
    const envelope = createEnvelope();

    await consumer.handle(envelope);

    expect(logger.info).toHaveBeenCalledWith('Domain event applied', {
      eventId: envelope.eventId,
      eventName: envelope.eventName,
      aggregateId: envelope.aggregateId
    });
  });

  it('adds causationId to Domain event applied meta fields when envelope carries one', async () => {
    const causationId = uuidv7();
    const consumer = createConsumer();
    const envelope = { ...createEnvelope(), causationId };

    await consumer.handle(envelope);

    expect(logger.info).toHaveBeenCalledWith('Domain event applied', {
      eventId: envelope.eventId,
      eventName: envelope.eventName,
      aggregateId: envelope.aggregateId,
      causationId
    });
  });

  it('omits causationId from Domain event applied meta fields when envelope lacks one', async () => {
    const consumer = createConsumer();
    const envelope = createEnvelope();

    await consumer.handle(envelope);

    expect(logger.info).toHaveBeenCalledWith('Domain event applied', {
      eventId: envelope.eventId,
      eventName: envelope.eventName,
      aggregateId: envelope.aggregateId
    });
    const infoCalls = (
      logger.info as Mock<(...args: [string, Record<string, unknown>]) => void>
    ).mock.calls;
    const logMeta = infoCalls[0]?.[1];
    expect(logMeta && 'causationId' in logMeta).toBe(false);
  });

  it('acknowledges a claim lost to a concurrent delivery as a duplicate', async () => {
    const consumer = createConsumer();
    const envelope = createEnvelope();
    run.mockRejectedValue(
      new EventAlreadyClaimedException(consumer.name, envelope.eventId)
    );

    await consumer.handle(envelope);

    expect(logger.info).toHaveBeenCalledWith('Duplicate domain event skipped', {
      eventId: envelope.eventId,
      eventName: envelope.eventName,
      aggregateId: envelope.aggregateId
    });
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('logs and rethrows a raw duplicate key error rather than treating it as already processed', async () => {
    const rawDuplicateKeyError = { code: 11000 };
    run.mockRejectedValue(rawDuplicateKeyError);
    const consumer = createConsumer();
    const envelope = createEnvelope();

    await expect(consumer.handle(envelope)).rejects.toBe(rawDuplicateKeyError);

    expect(logger.error).toHaveBeenCalledWith(
      'Domain event processing failed',
      rawDuplicateKeyError,
      {
        eventId: envelope.eventId,
        eventName: envelope.eventName,
        aggregateId: envelope.aggregateId
      }
    );
    expect(logger.info).not.toHaveBeenCalledWith(
      'Duplicate domain event skipped',
      expect.anything()
    );
  });

  it('rethrows and logs a business conflict raised while applying an event without treating it as a duplicate', async () => {
    const businessConflict = new DomainConflictException(
      'Bed is already deleted'
    );
    const apply = vi.fn(() => Promise.reject(businessConflict));
    const consumer = createConsumer({ apply });
    const envelope = createEnvelope();

    await expect(consumer.handle(envelope)).rejects.toBe(businessConflict);

    expect(logger.error).toHaveBeenCalledWith(
      'Domain event processing failed',
      businessConflict,
      {
        eventId: envelope.eventId,
        eventName: envelope.eventName,
        aggregateId: envelope.aggregateId
      }
    );
    expect(logger.info).not.toHaveBeenCalledWith(
      'Duplicate domain event skipped',
      expect.anything()
    );
  });

  it('logs and rethrows DomainConcurrentModificationException rather than treating it as already processed', async () => {
    const concurrentModification = new DomainConcurrentModificationException();
    run.mockRejectedValue(concurrentModification);
    const consumer = createConsumer();
    const envelope = createEnvelope();

    await expect(consumer.handle(envelope)).rejects.toBe(
      concurrentModification
    );

    expect(logger.error).toHaveBeenCalledWith(
      'Domain event processing failed',
      concurrentModification,
      {
        eventId: envelope.eventId,
        eventName: envelope.eventName,
        aggregateId: envelope.aggregateId
      }
    );
    expect(logger.info).not.toHaveBeenCalledWith(
      'Duplicate domain event skipped',
      expect.anything()
    );
  });

  it('logs and rethrows any other failure', async () => {
    const dbError = new Error('db down');
    run.mockRejectedValue(dbError);
    const consumer = createConsumer();
    const envelope = createEnvelope();

    await expect(consumer.handle(envelope)).rejects.toThrow(dbError);

    expect(logger.error).toHaveBeenCalledWith(
      'Domain event processing failed',
      dbError,
      {
        eventId: envelope.eventId,
        eventName: envelope.eventName,
        aggregateId: envelope.aggregateId
      }
    );
  });
});
