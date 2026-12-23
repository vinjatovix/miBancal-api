import type { AccountNameReader } from '../../../../Auth/application/queries/AccountNameReader.js';
import type { Bed } from '../../../Beds/domain/entities/Bed.js';
import type { BedRepository } from '../../../Beds/domain/repositories/interfaces/BedRepository.js';
import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import { describeForReader } from './describeForReader.js';
import type { LocationForReader } from './types/LocationForReader.js';

export type GetLocationByIdDependencies = {
  gardenAccess: GardenAccess;
  accountNameReader: AccountNameReader;
  bedRepository?: BedRepository | undefined;
};

export type GetLocationByIdResult = LocationForReader & {
  beds?: Bed[] | undefined;
};

export class GetLocationById {
  private readonly gardenAccess: GardenAccess;
  private readonly accountNameReader: AccountNameReader;
  private readonly bedRepository: BedRepository | undefined;

  constructor({
    gardenAccess,
    accountNameReader,
    bedRepository
  }: GetLocationByIdDependencies) {
    this.gardenAccess = gardenAccess;
    this.accountNameReader = accountNameReader;
    this.bedRepository = bedRepository;
  }

  async execute(
    id: string,
    userId: string,
    include?: string
  ): Promise<GetLocationByIdResult> {
    const opened = await this.gardenAccess.openLocation(id, userId);
    const read = await describeForReader(this.accountNameReader, opened);

    if (include === 'beds') {
      const beds = this.bedRepository
        ? await this.bedRepository.findByUserId(opened.ownerId, {
            locationId: id
          })
        : [];
      return { ...read, beds };
    }

    return read;
  }
}
