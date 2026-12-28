import type {
  CalendarDate,
  Coordinates
} from '../../../../../../shared/domain/value-objects/index.js';
import type { BedId } from '../../../../Beds/domain/BedId.js';
import { CropEndReason } from './CropEndReason.js';

export const TRANSPLANTED = 'transplanted';

export type StayEndReason = CropEndReason | typeof TRANSPLANTED;

export const STAY_END_REASONS = [
  CropEndReason.HARVESTED,
  CropEndReason.DEAD,
  CropEndReason.MISTAKE,
  CropEndReason.NOT_GERMINATED,
  CropEndReason.THINNED,
  CropEndReason.HANDED_OVER,
  TRANSPLANTED
] as const satisfies readonly StayEndReason[];

export type EndedStay = {
  bedId: BedId;
  enteredAt: CalendarDate;
  endedAt?: CalendarDate;
  lastDay: CalendarDate;
  endReason?: StayEndReason;
  removedAt?: Date;
  position?: Coordinates;
};
