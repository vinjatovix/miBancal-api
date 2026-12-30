import type { CalendarDate } from '../../../../../../shared/domain/value-objects/index.js';
import type { BedId } from '../../../../Beds/domain/BedId.js';
import type { PlantId } from '../../../../Plants/domain/PlantId.js';
import type { PlantInstanceId } from '../../PlantInstanceId.js';

/** A sowing that the gardener says they did, in the bed where it was done. */
export type CropSowing = {
  readonly bedId: BedId;
  readonly sownAt: CalendarDate;
};

export type CropSowingChange = {
  readonly cropId: PlantInstanceId;
  readonly plantId: PlantId;
  readonly before: CropSowing | undefined;
  readonly after: CropSowing | undefined;
};

export const isSameSowing = (
  one: CropSowing | undefined,
  other: CropSowing | undefined
): boolean =>
  one === undefined || other === undefined
    ? one === other
    : one.bedId === other.bedId && one.sownAt.equals(other.sownAt);
