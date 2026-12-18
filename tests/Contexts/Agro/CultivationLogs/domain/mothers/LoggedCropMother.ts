import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import type { LoggedCrop } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/LoggedCrop.js';

export class LoggedCropMother {
  static create(overrides: Partial<LoggedCrop> = {}): LoggedCrop {
    const bedId = randomBedId();

    return {
      bedOn: () => bedId,
      hasMoved: () => false,
      ...overrides
    };
  }

  static inNoBed(): LoggedCrop {
    return LoggedCropMother.create({ bedOn: () => undefined });
  }
}
