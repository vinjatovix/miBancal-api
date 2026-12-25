import type { AppLogger } from '../../../../shared/plugins/index.js';
import type { LocationAccessRepository } from '../../domain/repositories/interfaces/LocationAccessRepository.js';
import { ensureOwner } from '../services/accessGuards.js';
import type { GardenAccess } from '../services/GardenAccess.js';
import { editorNotFound } from '../services/sharingRefusals.js';

export type RevokeLocationEditorDependencies = {
  gardenAccess: GardenAccess;
  locationAccessRepository: LocationAccessRepository;
  logger: AppLogger;
};

export class RevokeLocationEditor {
  private readonly gardenAccess: GardenAccess;
  private readonly accesses: LocationAccessRepository;
  private readonly logger: AppLogger;

  constructor({
    gardenAccess,
    locationAccessRepository,
    logger
  }: RevokeLocationEditorDependencies) {
    this.gardenAccess = gardenAccess;
    this.accesses = locationAccessRepository;
    this.logger = logger;
  }

  async execute(
    locationId: string,
    accessId: string,
    userId: string
  ): Promise<void> {
    ensureOwner(await this.gardenAccess.openLocation(locationId, userId));

    const ended = await this.accesses.deleteByIdAndLocation(
      accessId,
      locationId
    );
    if (ended === null) throw editorNotFound();

    this.logger.info('Location access revoked', {
      locationId: ended.locationId,
      ownerId: ended.ownerId,
      editorId: ended.editorId
    });
  }
}
