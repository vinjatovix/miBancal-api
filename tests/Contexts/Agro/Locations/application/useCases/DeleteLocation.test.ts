import type { Mock } from 'vitest';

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
import { InvitedEmailRepositoryMock } from '../../../LocationSharing/__mocks__/InvitedEmailRepositoryMock.js';
import { LocationAccessRepositoryMock } from '../../../LocationSharing/__mocks__/LocationAccessRepositoryMock.js';
import { InvitedEmailMother } from '../../../LocationSharing/domain/mothers/InvitedEmailMother.js';
import { LocationAccessMother } from '../../../LocationSharing/domain/mothers/LocationAccessMother.js';
import { gardenAccessOver } from '../../../LocationSharing/fixtures/gardenAccess.js';
import { LocationRepositoryMock } from '../../__mocks__/LocationRepositoryMock.js';
import { LocationFactory } from '../../domain/mothers/LocationFactory.js';

describe('DeleteLocation', () => {
  let repository: LocationRepositoryMock;
  let publish: Mock<(...args: [DomainEvent[]]) => Promise<void>>;
  let eventBus: EventBus;
  let unitOfWork: UnitOfWorkMock;
  let locationAccessRepository: LocationAccessRepositoryMock;
  let invitedEmailRepository: InvitedEmailRepositoryMock;
  let useCase: DeleteLocation;
  const USER = 'grower';

  beforeEach(() => {
    repository = new LocationRepositoryMock();
    publish = vi
      .fn<(...args: [DomainEvent[]]) => Promise<void>>()
      .mockResolvedValue();
    eventBus = { publish, subscribe: vi.fn() };
    unitOfWork = new UnitOfWorkMock();
    locationAccessRepository = new LocationAccessRepositoryMock();
    invitedEmailRepository = new InvitedEmailRepositoryMock();
    useCase = new DeleteLocation({
      gardenAccess: gardenAccessOver({ locationRepository: repository }),
      locationRepository: repository,
      locationAccessRepository,
      invitedEmailRepository,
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
    vi.spyOn(repository, 'updateWithDiff').mockImplementation(write);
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
    vi.spyOn(repository, 'updateWithDiff').mockResolvedValue('written');
    const retryingUnitOfWork: UnitOfWork = {
      async run<T>(work: () => Promise<T>): Promise<T> {
        await work();

        return work();
      }
    };
    useCase = new DeleteLocation({
      gardenAccess: gardenAccessOver({ locationRepository: repository }),
      locationRepository: repository,
      locationAccessRepository,
      invitedEmailRepository,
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

  it('ends the accesses and invited emails of that location only, inside the unit', async () => {
    const location = LocationFactory.domainBase({});
    const { id: locationId, userId: ownerId } = location;
    repository.addToStorage(location);
    const otherAccess = LocationAccessMother.create({ ownerId });
    const otherEmail = InvitedEmailMother.withoutInvitation({ ownerId });
    locationAccessRepository.addToStorage(
      LocationAccessMother.create({ locationId, ownerId })
    );
    locationAccessRepository.addToStorage(otherAccess);
    invitedEmailRepository.addToStorage(
      InvitedEmailMother.withoutInvitation({ locationId, ownerId })
    );
    invitedEmailRepository.addToStorage(otherEmail);
    for (const [name, sharing] of [
      ['accesses', locationAccessRepository],
      ['invited emails', invitedEmailRepository]
    ] as const) {
      const traced = unitOfWork.trace(
        name,
        sharing.deleteAllByLocation.bind(sharing)
      );
      vi.spyOn(sharing, 'deleteAllByLocation').mockImplementation(traced);
    }

    await useCase.execute(locationId, ownerId, USER, [location.version]);

    expect(locationAccessRepository.stored()).toEqual([otherAccess]);
    expect(invitedEmailRepository.stored()).toEqual([otherEmail]);
    expect(unitOfWork.tracedCalls).toEqual([
      { name: 'accesses', insideUnit: true, unit: 1 },
      { name: 'invited emails', insideUnit: true, unit: 1 }
    ]);
  });
});
