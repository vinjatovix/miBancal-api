import type { UserSessionInfo } from '../../../../Auth/application/index.js';
import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import type { ComputeThermalProgress } from './ComputeThermalProgress.js';
import type { CropRead, CropReadOptions } from './interfaces/CropRead.js';

export type GetPlantInstanceByIdDependencies = {
  gardenAccess: GardenAccess;
  computeThermalProgress: ComputeThermalProgress;
};

export class GetPlantInstanceById {
  private readonly gardenAccess: GardenAccess;
  private readonly computeThermalProgress: ComputeThermalProgress;

  constructor({
    gardenAccess,
    computeThermalProgress
  }: GetPlantInstanceByIdDependencies) {
    this.gardenAccess = gardenAccess;
    this.computeThermalProgress = computeThermalProgress;
  }

  async execute(
    id: string,
    user: UserSessionInfo,
    options: CropReadOptions = {}
  ): Promise<CropRead> {
    const { record: crop } = await this.gardenAccess.openCrop(id, user.id);

    if (options.includeThermalProgress !== true) {
      return { crop };
    }

    const progress = await this.computeThermalProgress.execute([crop]);
    const thermalProgress = progress.get(crop.id);

    return thermalProgress === undefined ? { crop } : { crop, thermalProgress };
  }
}
