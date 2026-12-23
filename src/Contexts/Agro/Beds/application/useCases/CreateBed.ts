import {
  DomainConflictException,
  InvalidArgumentException
} from '../../../../shared/domain/errors/index.js';
import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import type { Bed } from '../../domain/entities/Bed.js';
import type { BedRepository } from '../../domain/repositories/interfaces/BedRepository.js';
import { bedInputMapper } from '../../mappers/bedInputMapper.js';
import type { CreateBedInput } from './interfaces/CreateBedInput.js';
import { toBedGeographicSnapshot } from './toBedGeographicSnapshot.js';

export type CreateBedDependencies = {
  bedRepository: BedRepository;
  gardenAccess: GardenAccess;
};

export class CreateBed {
  private readonly bedRepository: BedRepository;
  private readonly gardenAccess: GardenAccess;

  constructor({ bedRepository, gardenAccess }: CreateBedDependencies) {
    this.bedRepository = bedRepository;
    this.gardenAccess = gardenAccess;
  }

  async execute(dtoWithUserId: CreateBedInput, user: string): Promise<Bed> {
    if (!dtoWithUserId.locationId) {
      throw new InvalidArgumentException('Bed.locationId is required');
    }

    const exists = await this.bedRepository.exists(dtoWithUserId.id);

    if (exists) {
      throw new DomainConflictException(
        `Bed already exists: ${dtoWithUserId.id}`
      );
    }

    const { record: location, ownerId } = await this.gardenAccess.openLocation(
      dtoWithUserId.locationId,
      dtoWithUserId.userId
    );

    const bed = bedInputMapper.fromCreateInputToDomain(
      { ...dtoWithUserId, userId: ownerId },
      user,
      toBedGeographicSnapshot(location) ?? undefined
    );

    await this.bedRepository.save(bed);

    return bed;
  }
}
