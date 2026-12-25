import type { CalendarDate } from '../../../../shared/domain/value-objects/CalendarDate.js';
import type { BedId } from '../../Beds/domain/BedId.js';

export type CropMove = {
  on: CalendarDate;
  fromBedId: BedId;
  toBedId: BedId;
};

export type LoggedCrop = {
  bedOn(day: CalendarDate): BedId | undefined;
  hasMoved(move: CropMove): boolean;
};
