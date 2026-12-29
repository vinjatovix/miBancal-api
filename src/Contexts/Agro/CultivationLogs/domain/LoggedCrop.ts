import type { CalendarDate } from '../../../../shared/domain/value-objects/CalendarDate.js';
import type { BedId } from '../../Beds/domain/BedId.js';
import type { PlantInstanceId } from '../../PlantInstances/domain/PlantInstanceId.js';
import type { PlantId } from '../../Plants/domain/PlantId.js';

export type CropMove = {
  on: CalendarDate;
  fromBedId: BedId;
  toBedId: BedId;
};

export type LoggedCrop = {
  readonly id: PlantInstanceId;
  readonly plantId: PlantId;
  bedOn(day: CalendarDate): BedId | undefined;
  hasMoved(move: CropMove): boolean;
};
