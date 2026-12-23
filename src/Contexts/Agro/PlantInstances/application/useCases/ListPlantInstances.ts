import type { PaginatedResult } from '../../../../../shared/domain/query/interfaces/PaginatedResult.js';
import type { PaginationParams } from '../../../../../shared/domain/query/interfaces/PaginationParams.js';
import type { UserSessionInfo } from '../../../../Auth/application/index.js';
import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import type {
  ListPlantInstancesParams,
  PlantInstanceRepository,
  SharedBeds
} from '../../domain/repositories/interfaces/PlantInstanceRepository.js';
import type { ComputeThermalProgress } from './ComputeThermalProgress.js';
import type { CropRead } from './interfaces/CropRead.js';
import { openListedBeds } from './openListedBeds.js';

export type PlantInstanceIdFilter = {
  eq?: string | undefined;
  in?: readonly string[] | undefined;
};

export type ListPlantInstancesInput = {
  filter?:
    | {
        bedId?: PlantInstanceIdFilter | undefined;
        plantId?: PlantInstanceIdFilter | undefined;
      }
    | undefined;
  sort?: { sownAt?: 'asc' | 'desc' | undefined } | undefined;
  pagination: PaginationParams;
  includeThermalProgress?: boolean | undefined;
};

export type ListPlantInstancesDependencies = {
  gardenAccess: GardenAccess;
  plantInstanceRepository: PlantInstanceRepository;
  computeThermalProgress: ComputeThermalProgress;
};

const idsOf = (
  filter: PlantInstanceIdFilter | undefined
): readonly string[] | undefined => {
  if (filter?.in !== undefined) return filter.in;
  return filter?.eq === undefined ? undefined : [filter.eq];
};

const sortOf = (
  sort: ListPlantInstancesInput['sort']
): ListPlantInstancesParams['sort'] =>
  sort?.sownAt === undefined
    ? undefined
    : { field: 'sownAt', order: sort.sownAt };

export class ListPlantInstances {
  private readonly gardenAccess: GardenAccess;
  private readonly repository: PlantInstanceRepository;
  private readonly computeThermalProgress: ComputeThermalProgress;

  constructor({
    gardenAccess,
    plantInstanceRepository,
    computeThermalProgress
  }: ListPlantInstancesDependencies) {
    this.gardenAccess = gardenAccess;
    this.repository = plantInstanceRepository;
    this.computeThermalProgress = computeThermalProgress;
  }

  async execute(
    input: ListPlantInstancesInput,
    user: UserSessionInfo
  ): Promise<PaginatedResult<CropRead>> {
    const bedIds = idsOf(input.filter?.bedId);
    const page = await this.repository.listOwnedActive({
      userId: user.id,
      bedIds,
      sharedBeds: await this.sharedAmong(bedIds, user.id),
      plantIds: idsOf(input.filter?.plantId),
      sort: sortOf(input.sort),
      pagination: input.pagination
    });

    if (input.includeThermalProgress !== true) {
      return { ...page, data: page.data.map((crop) => ({ crop })) };
    }

    const progress = await this.computeThermalProgress.execute(page.data);

    return {
      ...page,
      data: page.data.map((crop) => {
        const thermalProgress = progress.get(crop.id);
        return thermalProgress === undefined
          ? { crop }
          : { crop, thermalProgress };
      })
    };
  }

  private async sharedAmong(
    bedIds: readonly string[] | undefined,
    userId: string
  ): Promise<readonly SharedBeds[]> {
    if (bedIds === undefined) return [];

    return (await openListedBeds(this.gardenAccess, bedIds, userId)).sharedBeds;
  }
}
