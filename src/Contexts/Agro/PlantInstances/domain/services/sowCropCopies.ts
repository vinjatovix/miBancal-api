import type { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';
import type { BedType } from '../../../Beds/domain/valueObjects/BedType.js';
import type { SeedLotId } from '../../../SeedLots/domain/SeedLotId.js';
import type { PlantInstance } from '../entities/PlantInstance.js';
import { type HoleId, randomHoleId } from '../HoleId.js';
import { randomPlantInstanceId } from '../PlantInstanceId.js';

type CropCopyBatch = {
  bedId: string;
  bedType?: BedType | undefined;
  liveSeedLotIds: ReadonlySet<SeedLotId>;
  sownAt: CalendarDate;
  sownHere?: boolean | undefined;
  actor: string;
  at: Date;
};

export const sowCropCopies = (
  crops: readonly PlantInstance[],
  { bedId, bedType, liveSeedLotIds, sownAt, sownHere, actor, at }: CropCopyBatch
): PlantInstance[] => {
  const newHoles = new Map<HoleId, HoleId>();
  const newHoleFor = (original: HoleId): HoleId => {
    const hole = newHoles.get(original) ?? randomHoleId();
    newHoles.set(original, hole);
    return hole;
  };

  return crops.map((crop) =>
    crop.sowCopyIn(
      {
        id: randomPlantInstanceId(),
        bedId,
        bedType,
        sownHere,
        ...(crop.seedLotId !== undefined &&
          liveSeedLotIds.has(crop.seedLotId) && { seedLotId: crop.seedLotId }),
        ...(crop.holeId !== undefined && { holeId: newHoleFor(crop.holeId) })
      },
      sownAt,
      actor,
      at
    )
  );
};
