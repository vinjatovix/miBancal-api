import type { AccountNameReader } from '../../../../Auth/application/queries/AccountNameReader.js';
import { ensureVersion } from '../../../../shared/application/utils/ensureVersion.js';
import {
  DomainConflictException,
  InvalidArgumentException
} from '../../../../shared/domain/errors/index.js';
import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import type { Location } from '../../domain/entities/Location.js';
import type { LocationChanges } from '../../domain/entities/types/LocationChanges.js';
import type { LocationRepository } from '../../domain/repositories/interfaces/LocationRepository.js';
import { locationDomainMapper } from '../../mappers/locationDomainMapper.js';
import { locationInputMapper } from '../../mappers/locationInputMapper.js';
import { describeForReader } from './describeForReader.js';
import type { UpdateLocationInput } from './interfaces/UpdateLocationInput.js';
import type { LocationForReader } from './types/LocationForReader.js';

export type UpdateLocationDependencies = {
  gardenAccess: GardenAccess;
  accountNameReader: AccountNameReader;
  locationRepository: LocationRepository;
};

export class UpdateLocation {
  private readonly gardenAccess: GardenAccess;
  private readonly accountNameReader: AccountNameReader;
  private readonly locationRepository: LocationRepository;

  constructor({
    gardenAccess,
    accountNameReader,
    locationRepository
  }: UpdateLocationDependencies) {
    this.gardenAccess = gardenAccess;
    this.accountNameReader = accountNameReader;
    this.locationRepository = locationRepository;
  }

  async execute(
    input: UpdateLocationInput,
    user: string,
    expectedVersions: readonly number[]
  ): Promise<LocationForReader> {
    const opened = await this.gardenAccess.openLocation(input.id, input.userId);
    const { record: location, ownerId } = opened;

    ensureVersion(location.version, expectedVersions, 'Location', input.id);

    if (input.name !== undefined && input.name.trim() !== location.name) {
      await this.ensureNameIsFree(ownerId, input.name, location.id);
    }

    const changes = locationInputMapper.toChanges(input);
    const before = locationDomainMapper.toPrimitives(location);
    const at = new Date();

    if (changes.name !== undefined) {
      location.rename(changes.name, user, at);
    }

    this.applySpatialChanges(location, changes, user, at);
    this.applyCoordinateChanges(
      location,
      changes.latitude,
      changes.longitude,
      user,
      at
    );

    const after = locationDomainMapper.toPrimitives(location);

    location.syncVersion(
      await this.locationRepository.updateWithDiff(before, after)
    );

    return describeForReader(this.accountNameReader, opened);
  }

  private applySpatialChanges(
    location: Location,
    changes: LocationChanges,
    user: string,
    at: Date
  ): void {
    if (changes.northAngle !== undefined) {
      location.updateSpatialCanvas(
        { northAngle: changes.northAngle },
        user,
        at
      );
    }
  }

  private applyCoordinateChanges(
    location: Location,
    latitude: number | null | undefined,
    longitude: number | null | undefined,
    user: string,
    at: Date
  ): void {
    if (latitude === undefined && longitude === undefined) {
      return;
    }
    if (latitude === undefined || longitude === undefined) {
      throw new InvalidArgumentException(
        'Both latitude and longitude must be provided together'
      );
    }
    location.updateCoordinates({ latitude, longitude }, user, at);
  }

  private async ensureNameIsFree(
    ownerId: string,
    name: string,
    ownId: string
  ): Promise<void> {
    const duplicate = await this.locationRepository.findActiveByNameForOwner(
      ownerId,
      name
    );

    if (duplicate !== null && duplicate.id !== ownId) {
      throw new DomainConflictException(
        `Location name already in use: ${name}`
      );
    }
  }
}
