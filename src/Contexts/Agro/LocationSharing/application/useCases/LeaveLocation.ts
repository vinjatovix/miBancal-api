import { DomainForbiddenException } from '../../../../shared/domain/errors/index.js';
import type { AppLogger } from '../../../../shared/plugins/index.js';
import type { LocationAccessRepository } from '../../domain/repositories/interfaces/LocationAccessRepository.js';
import type { GardenAccess } from '../services/GardenAccess.js';
import { editorNotFound } from '../services/sharingRefusals.js';

export type LeaveLocationDependencies = {
  gardenAccess: GardenAccess;
  locationAccessRepository: LocationAccessRepository;
  logger: AppLogger;
};

export class LeaveLocation {
  private readonly gardenAccess: GardenAccess;
  private readonly accesses: LocationAccessRepository;
  private readonly logger: AppLogger;

  constructor({
    gardenAccess,
    locationAccessRepository,
    logger
  }: LeaveLocationDependencies) {
    this.gardenAccess = gardenAccess;
    this.accesses = locationAccessRepository;
    this.logger = logger;
  }

  async execute(locationId: string, userId: string): Promise<void> {
    const { permission } = await this.gardenAccess.openLocation(
      locationId,
      userId
    );
    if (permission === 'owner') {
      throw new DomainForbiddenException('The owner cannot leave the location');
    }

    const ended = await this.accesses.deleteByEditorAndLocation(
      userId,
      locationId
    );
    if (ended === null) throw editorNotFound();

    this.logger.info('Location access left', {
      locationId: ended.locationId,
      ownerId: ended.ownerId,
      editorId: ended.editorId
    });
  }
}
