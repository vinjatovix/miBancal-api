import { v7 as uuidv7 } from 'uuid';

import { RemoveCropsOnBedDeletedConsumer } from '../../../../../../src/Contexts/Agro/PlantInstances/application/consumers/RemoveCropsOnBedDeletedConsumer.js';
import type { PlantInstanceRepository } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/repositories/interfaces/PlantInstanceRepository.js';
import { ERASED_AUTHOR_MARK } from '../../../../../../src/Contexts/PersonalData/domain/erasedAuthorMark.js';
import type { KafkaDomainEventEnvelope } from '../../../../../../src/Contexts/shared/application/consumers/index.js';
import type { UnitOfWork } from '../../../../../../src/Contexts/shared/application/interfaces/index.js';
import { InvalidArgumentException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import type { ProcessedEventsRepository } from '../../../../../../src/Contexts/shared/domain/events/index.js';
import { Metadata } from '../../../../../../src/Contexts/shared/domain/valueObject/Metadata.js';
import type { AppLogger } from '../../../../../../src/Contexts/shared/plugins/index.js';
import { random } from '../../../../shared/fixtures/random.js';
import { BedRepositoryMock } from '../../../Beds/__mocks__/BedRepositoryMock.js';
import { BedFactory } from '../../../Beds/domain/mothers/BedFactory.js';

const CONSUMER_NAME = 'bed-deleted-crop-cascade';
const OCCURRED_AT = '2026-11-17T10:00:00.000Z';

describe('RemoveCropsOnBedDeletedConsumer', () => {
  const claim = vi.fn<(...args: [string, string, Date?]) => Promise<void>>();
  const has = vi.fn<(...args: [string, string]) => Promise<boolean>>();
  const markAllInBedAsRemoved =
    vi.fn<(...args: [string, string, Date, string]) => Promise<number>>();
  const run = vi.fn();
  const logger: AppLogger = {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn()
  };

  let bedRepository: BedRepositoryMock;
  let consumer: RemoveCropsOnBedDeletedConsumer;

  beforeEach(() => {
    vi.clearAllMocks();
    claim.mockResolvedValue(undefined);
    has.mockResolvedValue(false);
    markAllInBedAsRemoved.mockResolvedValue(3);
    run.mockImplementation((operation: () => Promise<unknown>) => operation());

    const processedEventsRepository: ProcessedEventsRepository = {
      claim,
      has,
      count: vi.fn().mockResolvedValue(0),
      claimAll: vi.fn(),
      hasAll: vi.fn(),
      findClaimed: vi.fn(),
      claimTtlSeconds: vi.fn()
    };
    const plantInstanceRepository = {
      markAllInBedAsRemoved
    } as unknown as PlantInstanceRepository;
    const unitOfWork: UnitOfWork = { run };
    bedRepository = new BedRepositoryMock();

    consumer = new RemoveCropsOnBedDeletedConsumer({
      processedEventsRepository,
      bedRepository,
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

  it('names the last author that the stored bed holds now when an event is replayed', async () => {
    const bed = BedFactory.create({
      metadata: Metadata.update(
        Metadata.create('bed-creator'),
        ERASED_AUTHOR_MARK
      ),
      deleted: true,
      deletedAt: new Date(OCCURRED_AT)
    });
    bedRepository.addToStorage(bed);
    const envelope = { ...bedDeletedEnvelope(), aggregateId: bed.id };

    await consumer.handle(envelope);

    expect(markAllInBedAsRemoved).toHaveBeenCalledWith(
      bed.id,
      envelope.payload.ownerId,
      new Date(OCCURRED_AT),
      ERASED_AUTHOR_MARK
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

  it('acknowledges a bed with no active crops as a successful no-op', async () => {
    markAllInBedAsRemoved.mockResolvedValue(0);
    const envelope = bedDeletedEnvelope();

    await consumer.handle(envelope);

    expect(claim).toHaveBeenCalledWith(CONSUMER_NAME, envelope.eventId);
    expect(logger.info).toHaveBeenCalledWith('Domain event applied', {
      removedCrops: 0,
      eventId: envelope.eventId,
      eventName: envelope.eventName,
      aggregateId: envelope.aggregateId
    });
  });

  it.each([
    ['without an owner', { ownerId: undefined }],
    ['with an owner that is not a UUID', { ownerId: 'nobody' }],
    ['without the user who deleted the bed', { deletedBy: undefined }],
    ['with an empty deleter', { deletedBy: '' }]
  ])(
    'rejects a payload %s with an invalid argument exception',
    async (_case, overrides) => {
      const envelope = bedDeletedEnvelope(overrides);

      await expect(consumer.handle(envelope)).rejects.toThrow(
        `Malformed bed.deleted payload for event ${envelope.eventId}`
      );
      await expect(consumer.handle(envelope)).rejects.toBeInstanceOf(
        InvalidArgumentException
      );

      expect(run).not.toHaveBeenCalled();
      expect(claim).not.toHaveBeenCalled();
      expect(markAllInBedAsRemoved).not.toHaveBeenCalled();
    }
  );
});
