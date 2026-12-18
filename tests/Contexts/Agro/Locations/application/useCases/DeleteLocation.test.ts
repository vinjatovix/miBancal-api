import { DeleteLocation } from '../../../../../../src/Contexts/Agro/Locations/application/useCases/DeleteLocation.js';
import { LocationDeleted } from '../../../../../../src/Contexts/Agro/Locations/domain/events/index.js';
import type { EventBus } from '../../../../../../src/Contexts/shared/application/eventBus/index.js';
import type { UnitOfWork } from '../../../../../../src/Contexts/shared/application/interfaces/index.js';
import {
  DomainNotFoundException,
  DomainStaleVersionException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import type { DomainEvent } from '../../../../../../src/Contexts/shared/domain/events/index.js';
import { UnitOfWorkMock } from '../../../../shared/__mocks__/UnitOfWorkMock.js';
import { random } from '../../../../shared/fixtures/random.js';
import { LocationRepositoryMock } from '../../__mocks__/LocationRepositoryMock.js';
import { LocationFactory } from '../../domain/mothers/LocationFactory.js';

describe('DeleteLocation', () => {
  let repository: LocationRepositoryMock;
  let publish: jest.Mock<Promise<void>, [DomainEvent[]]>;
  let eventBus: EventBus;
  let unitOfWork: UnitOfWorkMock;
  let useCase: DeleteLocation;
  const USER = 'grower';

  beforeEach(() => {
    repository = new LocationRepositoryMock();
    publish = jest.fn<Promise<void>, [DomainEvent[]]>().mockResolvedValue();
    eventBus = { publish, subscribe: jest.fn() };
    unitOfWork = new UnitOfWorkMock();
    useCase = new DeleteLocation({
      locationRepository: repository,
      eventBus,
      unitOfWork
    });
  });

  it('soft-deletes the location (stored status: deleted)', async () => {
    const location = LocationFactory.domainBase({});
    repository.addToStorage(location);

    await useCase.execute(location.id, location.userId, USER, [
      location.version
    ]);

    expect(repository.getStoredPrimitives(location.id)?.status).toBe('deleted');
  });

  it('runs updateWithDiff and publish inside unitOfWork.run with exactly one location.deleted event', async () => {
    const location = LocationFactory.domainBase({});
    repository.addToStorage(location);
    const write = unitOfWork.trace(
      'updateWithDiff',
      repository.updateWithDiff.bind(repository)
    );
    jest.spyOn(repository, 'updateWithDiff').mockImplementation(write);
    publish.mockImplementation(
      unitOfWork.trace('publish', (): Promise<void> => Promise.resolve())
    );

    await useCase.execute(location.id, location.userId, USER, [
      location.version
    ]);

    expect(unitOfWork.runCount).toBe(1);
    expect(unitOfWork.tracedCalls).toEqual([
      { name: 'updateWithDiff', insideUnit: true, unit: 1 },
      { name: 'publish', insideUnit: true, unit: 1 }
    ]);
    expect(publish).toHaveBeenCalledTimes(1);

    const [firstCall] = publish.mock.calls;
    const published = firstCall?.[0] ?? [];
    expect(published).toHaveLength(1);

    const [event] = published;
    expect(event).toBeInstanceOf(LocationDeleted);
    expect(event?.payload).toEqual({
      locationId: location.id,
      ownerId: location.userId,
      deletedBy: USER,
      occurredAt: expect.any(String) as string
    });
    expect(repository.getStored(location.id)?.pullDomainEvents()).toHaveLength(
      0
    );
  });

  it('publishes the same pulled events on a retried unit of work callback', async () => {
    const location = LocationFactory.domainBase({});
    repository.addToStorage(location);
    jest.spyOn(repository, 'updateWithDiff').mockResolvedValue('written');
    const retryingUnitOfWork: UnitOfWork = {
      async run<T>(work: () => Promise<T>): Promise<T> {
        await work();

        return work();
      }
    };
    useCase = new DeleteLocation({
      locationRepository: repository,
      eventBus,
      unitOfWork: retryingUnitOfWork
    });

    await useCase.execute(location.id, location.userId, USER, [
      location.version
    ]);

    expect(publish).toHaveBeenCalledTimes(2);
    for (const [batch] of publish.mock.calls) {
      expect(batch).toHaveLength(1);
      expect(batch?.[0]).toBeInstanceOf(LocationDeleted);
    }
  });

  it('throws 404 for an unknown location and publishes nothing', async () => {
    await expect(
      useCase.execute(random.uuid(), random.uuid(), USER, [0])
    ).rejects.toBeInstanceOf(DomainNotFoundException);

    expect(unitOfWork.runCount).toBe(0);
    expect(publish).not.toHaveBeenCalled();
  });

  it('throws stale version when the expected version does not match and publishes nothing', async () => {
    const location = LocationFactory.domainBase({});
    repository.addToStorage(location);

    await expect(
      useCase.execute(location.id, location.userId, USER, [
        location.version + 1
      ])
    ).rejects.toBeInstanceOf(DomainStaleVersionException);

    expect(unitOfWork.runCount).toBe(0);
    expect(publish).not.toHaveBeenCalled();
  });
});
