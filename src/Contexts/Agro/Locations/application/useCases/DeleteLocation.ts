import type { EventBus } from '../../../../shared/application/eventBus/index.js';
import type { UnitOfWork } from '../../../../shared/application/interfaces/index.js';
import { ensureVersion } from '../../../../shared/application/utils/ensureVersion.js';
import { ensureOwner } from '../../../LocationSharing/application/services/accessGuards.js';
import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import type { InvitedEmailRepository } from '../../../LocationSharing/domain/repositories/interfaces/InvitedEmailRepository.js';
import type { LocationAccessRepository } from '../../../LocationSharing/domain/repositories/interfaces/LocationAccessRepository.js';
import type { LocationRepository } from '../../domain/repositories/interfaces/LocationRepository.js';
import { locationDomainMapper } from '../../mappers/locationDomainMapper.js';

export type DeleteLocationDependencies = {
  gardenAccess: GardenAccess;
  locationRepository: LocationRepository;
  locationAccessRepository: LocationAccessRepository;
  invitedEmailRepository: InvitedEmailRepository;
  eventBus: EventBus;
  unitOfWork: UnitOfWork;
};

export class DeleteLocation {
  private readonly gardenAccess: GardenAccess;
  private readonly locationRepository: LocationRepository;
  private readonly accesses: LocationAccessRepository;
  private readonly invitedEmails: InvitedEmailRepository;
  private readonly eventBus: EventBus;
  private readonly unitOfWork: UnitOfWork;

  constructor({
    gardenAccess,
    locationRepository,
    locationAccessRepository,
    invitedEmailRepository,
    eventBus,
    unitOfWork
  }: DeleteLocationDependencies) {
    this.gardenAccess = gardenAccess;
    this.locationRepository = locationRepository;
    this.accesses = locationAccessRepository;
    this.invitedEmails = invitedEmailRepository;
    this.eventBus = eventBus;
    this.unitOfWork = unitOfWork;
  }

  async execute(
    id: string,
    userId: string,
    user: string,
    expectedVersions: readonly number[]
  ): Promise<void> {
    const opened = await this.gardenAccess.openLocation(id, userId);
    ensureOwner(opened);
    const { record: location } = opened;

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
      await this.accesses.deleteAllByLocation(id);
      await this.invitedEmails.deleteAllByLocation(id);
      await this.eventBus.publish(events);
    });
  }
}
