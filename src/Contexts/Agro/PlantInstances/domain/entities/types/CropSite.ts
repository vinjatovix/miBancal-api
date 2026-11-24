import type { BedId } from '../../../../Beds/domain/BedId.js';
import type { BedType } from '../../../../Beds/domain/valueObjects/BedType.js';

export type CropSite = {
  bedId: BedId;
  locationId?: string;
  bedType?: BedType;
};
