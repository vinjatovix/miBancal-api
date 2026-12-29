import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import type { LoggedCrop } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/LoggedCrop.js';
import { randomPlantInstanceId } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import { randomPlantId } from '../../../../../../src/Contexts/Agro/Plants/domain/PlantId.js';

export class LoggedCropMother {
  static create(overrides: Partial<LoggedCrop> = {}): LoggedCrop {
    const bedId = randomBedId();

    return {
      id: randomPlantInstanceId(),
      plantId: randomPlantId(),
      bedOn: () => bedId,
      hasMoved: () => false,
      ...overrides
    };
  }

  static inNoBed(): LoggedCrop {
    return LoggedCropMother.create({ bedOn: () => undefined });
  }
}
