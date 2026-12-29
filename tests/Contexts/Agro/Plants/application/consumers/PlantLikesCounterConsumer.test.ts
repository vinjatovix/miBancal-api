import { v4 as uuidv4, v7 as uuidv7 } from 'uuid';

import { PlantLikesCounterConsumer } from '../../../../../../src/Contexts/Agro/Plants/application/consumers/PlantLikesCounterConsumer.js';
import type { PlantLikesCounterRepository } from '../../../../../../src/Contexts/Agro/Plants/domain/repositories/interfaces/PlantLikesCounterRepository.js';
import type { PlantRepository } from '../../../../../../src/Contexts/Agro/Plants/domain/repositories/interfaces/PlantRepository.js';
import type { KafkaDomainEventEnvelope } from '../../../../../../src/Contexts/shared/application/consumers/index.js';
import type { UnitOfWork } from '../../../../../../src/Contexts/shared/application/interfaces/index.js';
import type { ProcessedEventsRepository } from '../../../../../../src/Contexts/shared/domain/events/index.js';
import type { AppLogger } from '../../../../../../src/Contexts/shared/plugins/index.js';
import { PlantLikeRepositoryMock } from '../../../PlantLikes/__mocks__/PlantLikeRepositoryMock.js';
import { PlantLikeMother } from '../../../PlantLikes/domain/PlantLikeMother.js';

describe('PlantLikesCounterConsumer', () => {
  const claim = jest.fn().mockResolvedValue(undefined);
  const has = jest.fn().mockResolvedValue(false);
  const count = jest.fn().mockResolvedValue(0);

  const storedCounts = new Map<string, number>();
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

  let plantLikeRepository: PlantLikeRepositoryMock;
  let consumer: PlantLikesCounterConsumer;

  beforeEach(() => {
    jest.clearAllMocks();

    claim.mockResolvedValue(undefined);
    has.mockResolvedValue(false);
    count.mockResolvedValue(0);

    storedCounts.clear();
    plantLikeRepository = new PlantLikeRepositoryMock();
    getLikesCount.mockResolvedValue(0);
    getLikesCounts.mockResolvedValue(new Map());

    exists.mockResolvedValue(true);

    run.mockImplementation((operation: () => Promise<unknown>) => operation());

    const processedEventsRepository: ProcessedEventsRepository = {
      claim,
      has,
      count,
      claimAll: jest.fn(),
      hasAll: jest.fn(),
      findClaimed: jest.fn(),
      claimTtlSeconds: jest.fn()
    };

    const plantLikesCounterRepository: PlantLikesCounterRepository = {
      setLikesCount: (plantId, count) => {
        storedCounts.set(plantId, count);
        return Promise.resolve();
      },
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
      plantLikeRepository,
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

  const storeLikes = (plantId: string, total: number): void => {
    plantLikeRepository.whenFindAllOwnedByReturn(
      ...Array.from({ length: total }, () =>
        PlantLikeMother.of(uuidv4(), plantId)
      )
    );
  };

  describe('counter updates', () => {
    it.each(['plant.liked', 'plant.unliked'])(
      'stores the number of likes that exist and claims the event for a new %s event',
      async (eventName) => {
        const plantId = uuidv4();
        storeLikes(plantId, 3);
        storeLikes(uuidv4(), 2);
        const envelope = buildEnvelope(eventName, plantId);

        await consumer.handle(envelope);

        expect(run).toHaveBeenCalledTimes(1);
        expect(claim).toHaveBeenCalledWith(
          'plant-likes-counter',
          envelope.eventId
        );
        expect(storedCounts.get(plantId)).toBe(3);
        expect(info).toHaveBeenCalledWith(
          'Domain event applied',
          expect.objectContaining({
            eventId: envelope.eventId,
            eventName,
            aggregateId: plantId
          })
        );
      }
    );

    it('leaves zero when an unlike is handled before its like and no like is stored', async () => {
      const plantId = uuidv4();

      await consumer.handle(buildEnvelope('plant.unliked', plantId));
      await consumer.handle(buildEnvelope('plant.liked', plantId));

      expect(storedCounts.get(plantId)).toBe(0);
    });

    it('falls back to aggregateId when payload has no plantId', async () => {
      const aggregateId = uuidv4();
      storeLikes(aggregateId, 1);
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

      expect(storedCounts.get(aggregateId)).toBe(1);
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
      expect(storedCounts.has(plantId)).toBe(false);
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
