import type { CropRead } from '../../../../Contexts/Agro/PlantInstances/application/useCases/index.js';
import type { PlantInstancePrimitives } from '../../../../Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import {
  thermalProgressToPrimitives,
  type CropThermalProgressPrimitives
} from '../../../../Contexts/Agro/PlantInstances/domain/thermal/index.js';
import { plantInstanceDomainMapper } from '../../../../Contexts/Agro/PlantInstances/mappers/plantInstanceDomainMapper.js';

export type PlantInstanceResponse = PlantInstancePrimitives & {
  thermalProgress?: CropThermalProgressPrimitives;
};

export const toPlantInstanceResponse = ({
  crop,
  thermalProgress
}: CropRead): PlantInstanceResponse => ({
  ...plantInstanceDomainMapper.toPrimitives(crop),
  ...(thermalProgress !== undefined && {
    thermalProgress: thermalProgressToPrimitives(thermalProgress)
  })
});

export const includesThermalProgress = (query: {
  include?: readonly string[];
}): boolean => query.include?.includes('thermalProgress') === true;
