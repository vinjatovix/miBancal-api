import type { Mock } from 'vitest';

import { BedDeleted } from '../../../../../../src/Contexts/Agro/Beds/domain/events/index.js';
import type { DeletedLocation } from '../../../../../../src/Contexts/Agro/Locations/application/queries/index.js';
import { LocationContentsCascade } from '../../../../../../src/Contexts/Agro/Locations/application/services/LocationContentsCascade.js';
import { createUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import type { UnitOfWork } from '../../../../../../src/Contexts/shared/application/interfaces/index.js';
import type { OutboxRepository } from '../../../../../../src/Contexts/shared/application/outbox/index.js';
import type { DomainEvent } from '../../../../../../src/Contexts/shared/domain/events/index.js';
import { UnitOfWorkMock } from '../../../../shared/__mocks__/UnitOfWorkMock.js';
import { random } from '../../../../shared/fixtures/random.js';
import { BedRepositoryMock } from '../../../Beds/__mocks__/BedRepositoryMock.js';
import { BedFactory } from '../../../Beds/domain/mothers/BedFactory.js';
import { GreenhouseRepositoryMock } from '../../../Greenhouses/__mocks__/GreenhouseRepositoryMock.js';
import { GreenhouseFactory } from '../../../Greenhouses/domain/mothers/GreenhouseFactory.js';

describe('LocationContentsCascade', () => {
  let unitOfWork: UnitOfWorkMock;
  let greenhouseRepository: GreenhouseRepositoryMock;
  let bedRepository: BedRepositoryMock;
  let stageMock: Mock<(...args: [DomainEvent[]]) => Promise<void>>;
  let outboxRepository: OutboxRepository;
  let cascade: LocationContentsCascade;

  const buildDeletedLocation = (
    overrides: Partial<DeletedLocation> = {}
  ): DeletedLocation => ({
    id: random.uuid(),
    ownerId: random.uuid(),
    deletedBy: 'location-deleter',
    deletedAt: new Date('2026-12-17T12:00:00.000Z'),
    ...overrides
  });

  beforeEach(() => {
    unitOfWork = new UnitOfWorkMock();
    greenhouseRepository = new GreenhouseRepositoryMock();
    bedRepository = new BedRepositoryMock();
    stageMock = vi
      .fn<(...args: [DomainEvent[]]) => Promise<void>>()
      .mockResolvedValue();
    outboxRepository = { stage: stageMock };
    cascade = new LocationContentsCascade({
      unitOfWork,
      greenhouseRepository,
      bedRepository,
      outboxRepository
    });
  });

  it('reads greenhouses and beds inside unitOfWork.run, never before it', async () => {
    const location = buildDeletedLocation();
    const traceFindGreenhouses = unitOfWork.trace(
      'findGreenhouses',
      greenhouseRepository.findActiveByLocation.bind(greenhouseRepository)
    );
    const traceFindBeds = unitOfWork.trace(
      'findBeds',
      bedRepository.findActiveByLocation.bind(bedRepository)
    );
    vi.spyOn(greenhouseRepository, 'findActiveByLocation').mockImplementation(
      traceFindGreenhouses
    );
    vi.spyOn(bedRepository, 'findActiveByLocation').mockImplementation(
      traceFindBeds
    );

    await cascade.deleteContentsOf(location);

    expect(unitOfWork.tracedCalls).toEqual([
      { name: 'findGreenhouses', insideUnit: true, unit: 1 },
      { name: 'findBeds', insideUnit: true, unit: 1 }
    ]);
  });

  it('marks each active greenhouse and bed as deleted with given deletedBy and deletedAt and writes them once', async () => {
    const location = buildDeletedLocation();
    const greenhouse = GreenhouseFactory.create({
      userId: createUserId(location.ownerId),
      locationId: location.id
    });
    const bed = BedFactory.create({
      userId: createUserId(location.ownerId),
      locationId: location.id
    });
    greenhouseRepository.addToStorage(greenhouse);
    bedRepository.addToStorage(bed);

    const result = await cascade.deleteContentsOf(location);

    expect(result).toEqual({ deletedGreenhouses: 1, deletedBeds: 1 });
    const storedGreenhouse = greenhouseRepository.getStoredPrimitives(
      greenhouse.id
    );
    expect(storedGreenhouse?.status).toBe('deleted');
    expect(storedGreenhouse?.deletedAt).toEqual(
      location.deletedAt.toISOString()
    );
    expect(storedGreenhouse?.metadata?.updatedBy).toBe(location.deletedBy);

    const storedBed = bedRepository.getStoredPrimitives(bed.id);
    expect(storedBed?.deleted).toBe(true);
    expect(storedBed?.deletedAt).toEqual(location.deletedAt.toISOString());
    expect(storedBed?.metadata?.updatedBy).toBe(location.deletedBy);
  });

  it('stages one bed.deleted per deleted bed with location deleter and deletedAt instant', async () => {
    const location = buildDeletedLocation();
    const bed1 = BedFactory.create({
      userId: createUserId(location.ownerId),
      locationId: location.id
    });
    const bed2 = BedFactory.create({
      userId: createUserId(location.ownerId),
      locationId: location.id
    });
    bedRepository.addToStorage(bed1);
    bedRepository.addToStorage(bed2);

    await cascade.deleteContentsOf(location);

    expect(stageMock).toHaveBeenCalledTimes(1);
    const [stagedEvents] = stageMock.mock.calls[0] ?? [];
    expect(stagedEvents).toHaveLength(2);

    const [event1, event2] = stagedEvents as [BedDeleted, BedDeleted];
    expect(event1).toBeInstanceOf(BedDeleted);
    expect(event1.aggregateId).toBe(bed1.id);
    expect(event1.occurredAt).toEqual(location.deletedAt);
    expect(event1.payload).toEqual({
      bedId: bed1.id,
      ownerId: location.ownerId,
      deletedBy: location.deletedBy,
      occurredAt: location.deletedAt.toISOString()
    });

    expect(event2).toBeInstanceOf(BedDeleted);
    expect(event2.aggregateId).toBe(bed2.id);
    expect(event2.occurredAt).toEqual(location.deletedAt);
    expect(event2.payload).toEqual({
      bedId: bed2.id,
      ownerId: location.ownerId,
      deletedBy: location.deletedBy,
      occurredAt: location.deletedAt.toISOString()
    });
  });

  it('stages no event when deleting greenhouses without beds', async () => {
    const location = buildDeletedLocation();
    const greenhouse = GreenhouseFactory.create({
      userId: createUserId(location.ownerId),
      locationId: location.id
    });
    greenhouseRepository.addToStorage(greenhouse);

    const result = await cascade.deleteContentsOf(location);

    expect(result).toEqual({ deletedGreenhouses: 1, deletedBeds: 0 });
    expect(stageMock).not.toHaveBeenCalled();
  });

  it('reloads aggregates and stages fresh events on retried callback without throwing already deleted', async () => {
    const location = buildDeletedLocation();
    const bed = BedFactory.create({
      userId: createUserId(location.ownerId),
      locationId: location.id
    });
    bedRepository.addToStorage(bed);
    vi.spyOn(bedRepository, 'updateWithDiff').mockResolvedValue('written');

    const retryingUnitOfWork: UnitOfWork = {
      async run<T>(work: () => Promise<T>): Promise<T> {
        await work();
        return work();
      }
    };

    const retryingCascade = new LocationContentsCascade({
      unitOfWork: retryingUnitOfWork,
      greenhouseRepository,
      bedRepository,
      outboxRepository
    });

    await expect(retryingCascade.deleteContentsOf(location)).resolves.toEqual({
      deletedGreenhouses: 0,
      deletedBeds: 1
    });

    expect(stageMock).toHaveBeenCalledTimes(2);
  });

  it('writes and stages nothing and returns zeros when there are no greenhouses and no beds', async () => {
    const location = buildDeletedLocation();

    const result = await cascade.deleteContentsOf(location);

    expect(result).toEqual({ deletedGreenhouses: 0, deletedBeds: 0 });
    expect(stageMock).not.toHaveBeenCalled();
  });
});
