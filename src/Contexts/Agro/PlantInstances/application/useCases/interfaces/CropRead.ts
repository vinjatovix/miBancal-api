import type { PlantInstance } from '../../../domain/entities/PlantInstance.js';
import type { CropThermalProgress } from '../../../domain/thermal/index.js';

export type CropRead = {
  crop: PlantInstance;
  thermalProgress?: CropThermalProgress;
};

export type CropReadOptions = {
  includeThermalProgress?: boolean | undefined;
};
