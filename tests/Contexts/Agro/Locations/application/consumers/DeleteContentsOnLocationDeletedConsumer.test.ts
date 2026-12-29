import { v7 as uuidv7 } from 'uuid';

import { DeleteContentsOnLocationDeletedConsumer } from '../../../../../../src/Contexts/Agro/Locations/application/consumers/DeleteContentsOnLocationDeletedConsumer.js';
import type { LocationContentsCascade } from '../../../../../../src/Contexts/Agro/Locations/application/services/LocationContentsCascade.js';
import type { KafkaDomainEventEnvelope } from '../../../../../../src/Contexts/shared/application/consumers/index.js';
import type { UnitOfWork } from '../../../../../../src/Contexts/shared/application/interfaces/index.js';
import { InvalidArgumentException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import type { ProcessedEventsRepository } from '../../../../../../src/Contexts/shared/domain/events/index.js';
import type { AppLogger } from '../../../../../../src/Contexts/shared/plugins/index.js';
import { random } from '../../../../shared/fixtures/random.js';

const CONSUMER_NAME = 'location-deleted-contents-cascade';
const OCCURRED_AT = '2026-12-17T12:00:00.000Z';

describe('DeleteContentsOnLocationDeletedConsumer', () => {
  const claim = jest.fn<Promise<void>, [string, string, Date?]>();
  const has = jest.fn<Promise<boolean>, [string, string]>();
  const deleteContentsOf = jest.fn();
  const run = jest.fn();
  const logger: AppLogger = {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn()
  };

  let consumer: DeleteContentsOnLocationDeletedConsumer;

  beforeEach(() => {
    jest.clearAllMocks();
    claim.mockResolvedValue(undefined);
    has.mockResolvedValue(false);
    deleteContentsOf.mockResolvedValue({
      deletedGreenhouses: 2,
      deletedBeds: 3
    });
    run.mockImplementation((operation: () => Promise<unknown>) => operation());

    const processedEventsRepository: ProcessedEventsRepository = {
      claim,
      has,
      count: jest.fn().mockResolvedValue(0),
      claimAll: jest.fn(),
      hasAll: jest.fn(),
      findClaimed: jest.fn(),
      claimTtlSeconds: jest.fn()
    };
    const locationContentsCascade = {
      deleteContentsOf
    } as unknown as LocationContentsCascade;
    const unitOfWork: UnitOfWork = { run };

    consumer = new DeleteContentsOnLocationDeletedConsumer({
      processedEventsRepository,
      locationContentsCascade,
      unitOfWork,
      logger
    });
  });

  const locationDeletedEnvelope = (
    payload: Record<string, unknown> = {}
  ): KafkaDomainEventEnvelope => {
    const locationId = random.uuid();
    return {
      eventId: uuidv7(),
      eventName: 'location.deleted',
      aggregateId: locationId,
      occurredAt: OCCURRED_AT,
      payload: {
        locationId,
        ownerId: random.uuid(),
        deletedBy: 'location-deleter',
        occurredAt: OCCURRED_AT,
        ...payload
      }
    };
  };

  it('declares a stable name and handles only location deletions', () => {
    expect(consumer.name).toBe(CONSUMER_NAME);
    expect([...consumer.eventNames]).toEqual(['location.deleted']);
  });

  it('builds DeletedLocation from envelope and payload and delegates to locationContentsCascade', async () => {
    const envelope = locationDeletedEnvelope();

    await consumer.handle(envelope);

    expect(deleteContentsOf).toHaveBeenCalledTimes(1);
    expect(deleteContentsOf).toHaveBeenCalledWith({
      id: envelope.aggregateId,
      ownerId: envelope.payload.ownerId,
      deletedBy: 'location-deleter',
      deletedAt: new Date(OCCURRED_AT)
    });
  });

  it('takes the location identity and deletion instant from the envelope, not from the payload', async () => {
    const envelope = locationDeletedEnvelope({
      locationId: random.uuid(),
      occurredAt: '2020-01-01T00:00:00.000Z'
    });

    await consumer.handle(envelope);

    expect(deleteContentsOf).toHaveBeenCalledWith({
      id: envelope.aggregateId,
      ownerId: envelope.payload.ownerId,
      deletedBy: 'location-deleter',
      deletedAt: new Date(OCCURRED_AT)
    });
  });

  it('throws InvalidArgumentException on malformed payload and calls no cascade', async () => {
    const envelope = locationDeletedEnvelope({ ownerId: 'not-a-uuid' });

    await expect(consumer.handle(envelope)).rejects.toBeInstanceOf(
      InvalidArgumentException
    );
    expect(deleteContentsOf).not.toHaveBeenCalled();
  });

  it('logs the applied context with the deleted counts', async () => {
    const envelope = locationDeletedEnvelope();

    await consumer.handle(envelope);

    expect(logger.info).toHaveBeenCalledWith('Domain event applied', {
      deletedGreenhouses: 2,
      deletedBeds: 3,
      eventId: envelope.eventId,
      eventName: envelope.eventName,
      aggregateId: envelope.aggregateId
    });
  });
});
