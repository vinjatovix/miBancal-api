import type { Bed } from '../../../Beds/domain/entities/Bed.js';
import type { BedRepository } from '../../../Beds/domain/repositories/interfaces/BedRepository.js';
import type { PlantInstance } from '../../domain/entities/PlantInstance.js';
import type { PlantInstanceRepository } from '../../domain/repositories/interfaces/PlantInstanceRepository.js';
import type {
  PlantAnomalyList,
  PlantAnomalyListReader
} from '../queries/index.js';
import type { LivingCrop } from './interfaces/LivingCrop.js';

export type ListLocationLivingCropsDependencies = {
  bedRepository: BedRepository;
  plantInstanceRepository: PlantInstanceRepository;
  plantAnomalyListReader: PlantAnomalyListReader;
};

const livingCropOf = (
  crop: PlantInstance,
  bed: Bed | undefined,
  plant: PlantAnomalyList
): LivingCrop => ({
  plantInstanceId: crop.id,
  bedId: crop.bedId,
  plantId: crop.plantId,
  plantSlug: plant.slug,
  ...(bed?.environment !== undefined && { environment: bed.environment }),
  ...(plant.anomalies !== undefined && { anomalies: plant.anomalies })
});

export class ListLocationLivingCrops {
  private readonly bedRepository: BedRepository;
  private readonly plantInstanceRepository: PlantInstanceRepository;
  private readonly plantAnomalyListReader: PlantAnomalyListReader;

  constructor({
    bedRepository,
    plantInstanceRepository,
    plantAnomalyListReader
  }: ListLocationLivingCropsDependencies) {
    this.bedRepository = bedRepository;
    this.plantInstanceRepository = plantInstanceRepository;
    this.plantAnomalyListReader = plantAnomalyListReader;
  }

  async execute(locationId: string, userId: string): Promise<LivingCrop[]> {
    const beds = await this.bedRepository.findByUserId(userId, { locationId });
    if (beds.length === 0) return [];

    const crops = await this.livingCropsIn(beds, userId);
    if (crops.length === 0) return [];

    const plantsById = await this.plantsOf(crops);
    const bedsById = new Map(beds.map((bed) => [bed.id, bed]));

    return crops.flatMap((crop) => {
      const plant = plantsById.get(crop.plantId);

      return plant === undefined
        ? []
        : [livingCropOf(crop, bedsById.get(crop.bedId), plant)];
    });
  }

  private async livingCropsIn(
    beds: readonly Bed[],
    userId: string
  ): Promise<PlantInstance[]> {
    const crops = await this.plantInstanceRepository.findActiveByBedIds(
      beds.map((bed) => bed.id),
      userId
    );

    return crops.filter((crop) => crop.isLiving());
  }

  private async plantsOf(
    crops: readonly PlantInstance[]
  ): Promise<Map<string, PlantAnomalyList>> {
    const plantIds = [...new Set(crops.map((crop) => crop.plantId))];
    const plants =
      await this.plantAnomalyListReader.findAnomalyListsByIds(plantIds);

    return new Map(plants.map((plant) => [plant.id, plant]));
  }
}
