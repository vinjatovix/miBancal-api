import { v7 as uuidv7 } from 'uuid';

import { RemoveCropsOnBedDeletedConsumer } from '../../../../../../src/Contexts/Agro/PlantInstances/application/consumers/RemoveCropsOnBedDeletedConsumer.js';
import type { PlantInstanceRepository } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/repositories/interfaces/PlantInstanceRepository.js';
import type { UnitOfWork } from '../../../../../../src/Contexts/shared/application/interfaces/index.js';
import {
  DomainConflictException,
  InvalidArgumentException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import type {
  KafkaDomainEventEnvelope,
  ProcessedEventsRepository
} from '../../../../../../src/Contexts/shared/domain/events/index.js';
import type { AppLogger } from '../../../../../../src/Contexts/shared/plugins/index.js';
import { random } from '../../../../shared/fixtures/random.js';

const CONSUMER_NAME = 'bed-deleted-crop-cascade';
const OCCURRED_AT = '2026-11-17T10:00:00.000Z';

describe('RemoveCropsOnBedDeletedConsumer', () => {
  const claim = jest.fn<Promise<void>, [string, string, Date?]>();
  const has = jest.fn<Promise<boolean>, [string, string]>();
  const markAllInBedAsRemoved = jest.fn<
    Promise<number>,
    [string, string, Date, string]
  >();
  const run = jest.fn();
  const logger: AppLogger = {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn()
  };

  let consumer: RemoveCropsOnBedDeletedConsumer;

  beforeEach(() => {
    jest.clearAllMocks();
    claim.mockResolvedValue(undefined);
    has.mockResolvedValue(false);
    markAllInBedAsRemoved.mockResolvedValue(3);
    run.mockImplementation((operation: () => Promise<unknown>) => operation());

    const processedEventsRepository: ProcessedEventsRepository = {
      claim,
      has,
      count: jest.fn().mockResolvedValue(0),
      claimTtlSeconds: jest.fn()
    };
    const plantInstanceRepository = {
      markAllInBedAsRemoved
    } as unknown as PlantInstanceRepository;
    const unitOfWork: UnitOfWork = { run };

    consumer = new RemoveCropsOnBedDeletedConsumer({
      processedEventsRepository,
      plantInstanceRepository,
      unitOfWork,
      logger
    });
  });

  const bedDeletedEnvelope = (
    payload: Record<string, unknown> = {}
  ): KafkaDomainEventEnvelope => {
    const bedId = random.uuid();
    return {
      eventId: uuidv7(),
      eventName: 'bed.deleted',
      aggregateId: bedId,
      occurredAt: OCCURRED_AT,
      payload: {
        bedId,
        ownerId: random.uuid(),
        deletedBy: 'gardener',
        occurredAt: OCCURRED_AT,
        ...payload
      }
    };
  };

  it('declares a stable name and handles only bed deletions', () => {
    expect(consumer.name).toBe(CONSUMER_NAME);
    expect([...consumer.eventNames]).toEqual(['bed.deleted']);
  });

  it('retires every crop of the bed on behalf of the deleter at the deletion instant', async () => {
    const envelope = bedDeletedEnvelope();

    await consumer.handle(envelope);

    expect(markAllInBedAsRemoved).toHaveBeenCalledTimes(1);
    expect(markAllInBedAsRemoved).toHaveBeenCalledWith(
      envelope.aggregateId,
      envelope.payload.ownerId,
      new Date(OCCURRED_AT),
      'gardener'
    );
  });

  it('takes the bed identity and the removal instant from the envelope, not from the payload', async () => {
    const envelope = bedDeletedEnvelope({
      bedId: random.uuid(),
      occurredAt: '2020-01-01T00:00:00.000Z'
    });

    await consumer.handle(envelope);

    expect(markAllInBedAsRemoved).toHaveBeenCalledWith(
      envelope.aggregateId,
      expect.any(String),
      new Date(OCCURRED_AT),
      expect.any(String)
    );
  });

  it('stamps the claim at processing time, not at the deletion instant, so it outlives the broker copy of the event', async () => {
    const envelope = bedDeletedEnvelope();

    await consumer.handle(envelope);

    expect(claim).toHaveBeenCalledWith(CONSUMER_NAME, envelope.eventId);
  });

  it('claims the event and retires the crops inside one unit of work', async () => {
    const envelope = bedDeletedEnvelope();
    let pendingOperation: (() => Promise<unknown>) | undefined;
    run.mockImplementation((operation: () => Promise<unknown>) => {
      pendingOperation = operation;
      return Promise.resolve();
    });

    await consumer.handle(envelope);

    expect(run).toHaveBeenCalledTimes(1);
    expect(claim).not.toHaveBeenCalled();
    expect(markAllInBedAsRemoved).not.toHaveBeenCalled();

    await pendingOperation?.();

    expect(claim).toHaveBeenCalledTimes(1);
    expect(markAllInBedAsRemoved).toHaveBeenCalledTimes(1);
    expect(claim.mock.invocationCallOrder[0]).toBeLessThan(
      markAllInBedAsRemoved.mock.invocationCallOrder[0] ?? 0
    );
  });

  it('skips an event it already processed without touching any crop', async () => {
    const envelope = bedDeletedEnvelope();
    has.mockResolvedValue(true);

    await consumer.handle(envelope);

    expect(has).toHaveBeenCalledWith(CONSUMER_NAME, envelope.eventId);
    expect(run).not.toHaveBeenCalled();
    expect(claim).not.toHaveBeenCalled();
    expect(markAllInBedAsRemoved).not.toHaveBeenCalled();
  });

  it('acknowledges a bed with no active crops as a successful no-op', async () => {
    markAllInBedAsRemoved.mockResolvedValue(0);

    await expect(
      consumer.handle(bedDeletedEnvelope())
    ).resolves.toBeUndefined();

    expect(claim).toHaveBeenCalledTimes(1);
  });

  it('ignores events other than bed deletions', async () => {
    const envelope = { ...bedDeletedEnvelope(), eventName: 'plant.liked' };

    await consumer.handle(envelope);

    expect(has).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
    expect(markAllInBedAsRemoved).not.toHaveBeenCalled();
  });

  it.each([
    ['without an owner', { ownerId: undefined }],
    ['with an owner that is not a UUID', { ownerId: 'nobody' }],
    ['without the user who deleted the bed', { deletedBy: undefined }],
    ['with an empty deleter', { deletedBy: '' }]
  ])(
    'rejects a payload %s as non-retryable, so it is dead-lettered and never applied',
    async (_case, overrides) => {
      const envelope = bedDeletedEnvelope(overrides);

      await expect(consumer.handle(envelope)).rejects.toBeInstanceOf(
        InvalidArgumentException
      );

      expect(run).not.toHaveBeenCalled();
      expect(claim).not.toHaveBeenCalled();
      expect(markAllInBedAsRemoved).not.toHaveBeenCalled();
    }
  );

  it('treats a claim lost to a concurrent delivery as already processed', async () => {
    run.mockRejectedValue(
      new DomainConflictException('Duplicate document with {"_id":"..."}')
    );

    await expect(
      consumer.handle(bedDeletedEnvelope())
    ).resolves.toBeUndefined();
  });

  it('treats a raw duplicate key error from the claim as already processed', async () => {
    run.mockRejectedValue({
      code: 11000,
      message: 'E11000 duplicate key error collection'
    });

    await expect(
      consumer.handle(bedDeletedEnvelope())
    ).resolves.toBeUndefined();
  });

  it('rethrows any other failure so the delivery is retried', async () => {
    const failure = new Error('database connection lost');
    run.mockRejectedValue(failure);

    await expect(consumer.handle(bedDeletedEnvelope())).rejects.toBe(failure);
  });
});
