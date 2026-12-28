import type { CalendarDate } from '../../../../../shared/domain/value-objects/CalendarDate.js';
import type { UserId } from '../../../../Auth/domain/UserId.js';
import type { BedId } from '../../../Beds/domain/BedId.js';
import type { PlantId } from '../../../Plants/domain/PlantId.js';
import type { PlantInstanceId } from '../../domain/PlantInstanceId.js';

export type HandoverBed = {
  readonly id: BedId;
  readonly name: string;
  /** `null` for a bed that is in no location. */
  readonly locationId: string | null;
};

export type HandedCrop = {
  readonly plantId: PlantId;
  /** The crop in the records of the giver. */
  readonly leftAs: PlantInstanceId;
  /** The crop in the records of the receiver. */
  readonly arrivedAs: PlantInstanceId;
};

type HandoverPlaces = {
  readonly from: HandoverBed;
  readonly to: HandoverBed;
};

export type HandoverItem =
  | (HandoverPlaces & {
      readonly scope: 'bed';
      readonly crops: readonly HandedCrop[];
    })
  | (HandoverPlaces & {
      readonly scope: 'instance';
      readonly crop: HandedCrop;
    });

export type Handover = {
  readonly giverId: UserId;
  readonly giverName: string;
  readonly receiverId: UserId;
  readonly on: CalendarDate;
  readonly at: Date;
  readonly items: readonly HandoverItem[];
};

/** The memory of a handover, in the log of each of the two people. */
export interface HandoverLog {
  /** Runs inside the unit of work of the handover, once per attempt of it. */
  record(handover: Handover): Promise<void>;
}
