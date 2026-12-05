import type { UserSessionInfo } from '../../../../Auth/application/index.js';
import { ensureFound } from '../../../../shared/application/utils/ensureFound.js';
import type { PlantInstanceRepository } from '../../domain/repositories/interfaces/PlantInstanceRepository.js';
import type { ComputeThermalProgress } from './ComputeThermalProgress.js';
import type { CropRead, CropReadOptions } from './interfaces/CropRead.js';

export type GetPlantInstanceByIdDependencies = {
  plantInstanceRepository: PlantInstanceRepository;
  computeThermalProgress: ComputeThermalProgress;
};

export class GetPlantInstanceById {
  private readonly repository: PlantInstanceRepository;
  private readonly computeThermalProgress: ComputeThermalProgress;

  constructor({
    plantInstanceRepository,
    computeThermalProgress
  }: GetPlantInstanceByIdDependencies) {
    this.repository = plantInstanceRepository;
    this.computeThermalProgress = computeThermalProgress;
  }

  async execute(
    id: string,
    user: UserSessionInfo,
    options: CropReadOptions = {}
  ): Promise<CropRead> {
    const crop = ensureFound(
      await this.repository.findOwnedActiveById(id, user.id),
      'PlantInstance',
      id
    );

    if (options.includeThermalProgress !== true) {
      return { crop };
    }

    const progress = await this.computeThermalProgress.execute([crop], user);
    const thermalProgress = progress.get(crop.id);

    return thermalProgress === undefined ? { crop } : { crop, thermalProgress };
  }
}
