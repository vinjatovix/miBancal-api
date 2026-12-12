import { v4 as uuidv4, v7 as uuidv7 } from 'uuid';

import { PlantLikesCounterConsumer } from '../../../../../../src/Contexts/Agro/Plants/application/consumers/PlantLikesCounterConsumer.js';
import type { PlantLikesCounterRepository } from '../../../../../../src/Contexts/Agro/Plants/domain/repositories/interfaces/PlantLikesCounterRepository.js';
import type { PlantRepository } from '../../../../../../src/Contexts/Agro/Plants/domain/repositories/interfaces/PlantRepository.js';
import type { KafkaDomainEventEnvelope } from '../../../../../../src/Contexts/shared/application/consumers/index.js';
import type { UnitOfWork } from '../../../../../../src/Contexts/shared/application/interfaces/index.js';
import type { ProcessedEventsRepository } from '../../../../../../src/Contexts/shared/domain/events/index.js';
import type { AppLogger } from '../../../../../../src/Contexts/shared/plugins/index.js';

describe('PlantLikesCounterConsumer', () => {
  const claim = jest.fn().mockResolvedValue(undefined);
  const has = jest.fn().mockResolvedValue(false);
  const count = jest.fn().mockResolvedValue(0);

  const increment = jest.fn().mockResolvedValue(undefined);
  const decrement = jest.fn().mockResolvedValue(undefined);
  const getLikesCount = jest.fn().mockResolvedValue(0);
  const getLikesCounts = jest.fn().mockResolvedValue(new Map());

  const exists = jest.fn().mockResolvedValue(true);

  const run = jest
    .fn()
    .mockImplementation((operation: () => Promise<unknown>) => operation());

  const debug = jest.fn();
  const info = jest.fn();
  const warn = jest.fn();
  const error = jest.fn();

  let consumer: PlantLikesCounterConsumer;

  beforeEach(() => {
    jest.clearAllMocks();

    claim.mockResolvedValue(undefined);
    has.mockResolvedValue(false);
    count.mockResolvedValue(0);

    increment.mockResolvedValue(undefined);
    decrement.mockResolvedValue(undefined);
    getLikesCount.mockResolvedValue(0);
    getLikesCounts.mockResolvedValue(new Map());

    exists.mockResolvedValue(true);

    run.mockImplementation((operation: () => Promise<unknown>) => operation());

    const processedEventsRepository: ProcessedEventsRepository = {
      claim,
      has,
      count,
      claimTtlSeconds: jest.fn()
    };

    const plantLikesCounterRepository: PlantLikesCounterRepository = {
      increment,
      decrement,
      decrementMany: jest.fn(),
      getLikesCount,
      getLikesCounts
    };

    const plantRepository = {
      findById: jest.fn(),
      findByIds: jest.fn(),
      findActiveById: jest.fn(),
      save: jest.fn(),
      updateWithDiff: jest.fn(),
      findAll: jest.fn(),
      exists
    } as unknown as PlantRepository;

    const unitOfWork: UnitOfWork = {
      run
    };

    const logger: AppLogger = {
      debug,
      info,
      warn,
      error
    };

    consumer = new PlantLikesCounterConsumer({
      processedEventsRepository,
      plantLikesCounterRepository,
      plantRepository,
      unitOfWork,
      logger
    });
  });

  const buildEnvelope = (
    eventName: string,
    plantId: string = uuidv4(),
    eventId: string = uuidv7()
  ): KafkaDomainEventEnvelope => ({
    eventId,
    eventName,
    aggregateId: plantId,
    occurredAt: new Date().toISOString(),
    payload: {
      plantId,
      userId: uuidv4(),
      likedAt: new Date().toISOString()
    }
  });

  describe('event handling declaration', () => {
    it('exposes a stable name and the declared event names it handles', () => {
      expect(consumer.name).toBe('plant-likes-counter');
      expect(
        [...consumer.eventNames].sort((a, b) => a.localeCompare(b))
      ).toEqual(['plant.liked', 'plant.unliked']);
    });
  });

  describe('counter updates', () => {
    it('applies increment and claims event id for a new plant.liked event', async () => {
      const plantId = uuidv4();
      const envelope = buildEnvelope('plant.liked', plantId);

      await consumer.handle(envelope);

      expect(run).toHaveBeenCalledTimes(1);
      expect(claim).toHaveBeenCalledWith(
        'plant-likes-counter',
        envelope.eventId
      );
      expect(increment).toHaveBeenCalledWith(plantId);
      expect(info).toHaveBeenCalledWith(
        'Domain event applied',
        expect.objectContaining({
          eventId: envelope.eventId,
          eventName: 'plant.liked',
          aggregateId: plantId
        })
      );
    });

    it('applies decrement and claims event id for a new plant.unliked event', async () => {
      const plantId = uuidv4();
      const envelope = buildEnvelope('plant.unliked', plantId);

      await consumer.handle(envelope);

      expect(run).toHaveBeenCalledTimes(1);
      expect(claim).toHaveBeenCalledWith(
        'plant-likes-counter',
        envelope.eventId
      );
      expect(decrement).toHaveBeenCalledWith(plantId);
      expect(info).toHaveBeenCalledWith(
        'Domain event applied',
        expect.objectContaining({
          eventId: envelope.eventId,
          eventName: 'plant.unliked',
          aggregateId: plantId
        })
      );
    });

    it('falls back to aggregateId when payload has no plantId', async () => {
      const aggregateId = uuidv4();
      const envelope: KafkaDomainEventEnvelope = {
        eventId: uuidv7(),
        eventName: 'plant.liked',
        aggregateId,
        occurredAt: new Date().toISOString(),
        payload: {
          userId: uuidv4(),
          likedAt: new Date().toISOString()
        }
      };

      await consumer.handle(envelope);

      expect(increment).toHaveBeenCalledWith(aggregateId);
    });

    it('claims event without modifying counter when target plant does not exist', async () => {
      const plantId = uuidv4();
      const envelope = buildEnvelope('plant.liked', plantId);
      exists.mockResolvedValue(false);

      await consumer.handle(envelope);

      expect(claim).toHaveBeenCalledWith(
        'plant-likes-counter',
        envelope.eventId
      );
      expect(increment).not.toHaveBeenCalled();
      expect(info).toHaveBeenCalledWith(
        'Domain event target plant not found; acknowledged without counter update',
        expect.objectContaining({
          eventId: envelope.eventId,
          eventName: 'plant.liked',
          plantId
        })
      );
    });
  });
});
