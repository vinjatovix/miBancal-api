import type { CalendarDate } from '../../../../../../shared/domain/value-objects/index.js';
import type { BedId } from '../../../../Beds/domain/BedId.js';

export type CropResidence = {
  bedId: BedId;
  locationId?: string;
  from: CalendarDate;
};
