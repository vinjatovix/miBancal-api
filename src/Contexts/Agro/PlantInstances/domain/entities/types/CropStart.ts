import type { CalendarDate } from '../../../../../../shared/domain/value-objects/index.js';
import type { BedId } from '../../../../Beds/domain/BedId.js';
import type { PlantId } from '../../../../Plants/domain/PlantId.js';
import type { PlantInstanceId } from '../../PlantInstanceId.js';

/** How the gardener says that the crop began in the garden, and in which bed. */
export type CropStart =
  | {
      readonly type: 'sowing';
      readonly bedId: BedId;
      readonly day: CalendarDate;
    }
  | {
      readonly type: 'seedlingPlanting';
      readonly bedId: BedId;
      readonly day: CalendarDate;
      readonly nursery?: string;
    };

export type CropStartChange = {
  readonly cropId: PlantInstanceId;
  readonly plantId: PlantId;
  readonly before: CropStart | undefined;
  readonly after: CropStart | undefined;
};

export const nurseryOf = (start: CropStart): string | undefined =>
  start.type === 'seedlingPlanting' ? start.nursery : undefined;

export const isSameStart = (
  one: CropStart | undefined,
  other: CropStart | undefined
): boolean =>
  one === undefined || other === undefined
    ? one === other
    : one.type === other.type &&
      one.bedId === other.bedId &&
      one.day.equals(other.day) &&
      nurseryOf(one) === nurseryOf(other);

/** An equal planting may still lack its entry, which a later save writes. */
export const concernsTheLog = ({
  before,
  after
}: Pick<CropStartChange, 'before' | 'after'>): boolean =>
  !isSameStart(before, after) || after?.type === 'seedlingPlanting';
