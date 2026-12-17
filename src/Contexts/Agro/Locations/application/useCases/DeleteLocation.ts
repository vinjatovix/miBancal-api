import type { EventBus } from '../../../../shared/application/eventBus/index.js';
import type { UnitOfWork } from '../../../../shared/application/interfaces/index.js';
import { ensureFound } from '../../../../shared/application/utils/ensureFound.js';
import { ensureVersion } from '../../../../shared/application/utils/ensureVersion.js';
import type { LocationRepository } from '../../domain/repositories/interfaces/LocationRepository.js';
import { locationDomainMapper } from '../../mappers/locationDomainMapper.js';

export type DeleteLocationDependencies = {
  locationRepository: LocationRepository;
  eventBus: EventBus;
  unitOfWork: UnitOfWork;
};

export class DeleteLocation {
  private readonly locationRepository: LocationRepository;
  private readonly eventBus: EventBus;
  private readonly unitOfWork: UnitOfWork;

  constructor({
    locationRepository,
    eventBus,
    unitOfWork
  }: DeleteLocationDependencies) {
    this.locationRepository = locationRepository;
    this.eventBus = eventBus;
    this.unitOfWork = unitOfWork;
  }

  async execute(
    id: string,
    userId: string,
    user: string,
    expectedVersions: readonly number[]
  ): Promise<void> {
    const location = ensureFound(
      await this.locationRepository.findOwnedActiveById(id, userId),
      'Location',
      id
    );

    ensureVersion(location.version, expectedVersions, 'Location', id);

    const before = locationDomainMapper.toPrimitives(location);
    location.markAsDeleted(user, new Date());
    const after = locationDomainMapper.toPrimitives(location);

    // Pulled before `run` because the unit of work may retry its callback; a
    // second attempt would drain an empty buffer and commit the deletion with
    // no events.
    const events = location.pullDomainEvents();

    await this.unitOfWork.run(async () => {
      await this.locationRepository.updateWithDiff(before, after);
      await this.eventBus.publish(events);
    });
  }
}
