import type {
  CalendarDate,
  Coordinates
} from '../../../../../../shared/domain/value-objects/index.js';
import type { UserId } from '../../../../../Auth/domain/UserId.js';
import type { BedId } from '../../../../Beds/domain/BedId.js';
import type { BedType } from '../../../../Beds/domain/valueObjects/BedType.js';

/** Where a crop goes when it changes owner. */
export type CropHandover = {
  readonly on: CalendarDate;
  readonly receiverId: UserId;
  readonly bedId: BedId;
  /** The variety of its seed lot, for a crop that has none of its own. */
  readonly lotVariety?: string | undefined;
  /** Absent for a crop that stays in its place, inside its container. */
  readonly replanting?:
    | {
        readonly bedType?: BedType | undefined;
        readonly position?: Coordinates | undefined;
      }
    | undefined;
};
