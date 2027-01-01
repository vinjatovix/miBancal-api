import type { CalendarDate } from '../../../../shared/domain/value-objects/CalendarDate.js';
import type { BedId } from '../../Beds/domain/BedId.js';
import type { PlantInstanceId } from '../../PlantInstances/domain/PlantInstanceId.js';
import type { PlantId } from '../../Plants/domain/PlantId.js';
import type { ReminderType } from './entities/types/ReminderType.js';

export type LoggedActionType =
  | Exclude<ReminderType, 'rotation'>
  | 'recovery'
  | 'handover'
  | 'seedlingPlanting';

export const isMove = (type: LoggedActionType): boolean =>
  type === 'transplant' || type === 'prickingOut';

/** What a reminder needs to know of work that the gardener wrote down. */
export type LoggedAction = {
  readonly scope: 'bed' | 'instance' | 'crops';
  readonly bedId: BedId;
  /** `undefined` for work on a whole bed. */
  readonly namedCropIds: readonly PlantInstanceId[] | undefined;
  readonly plantId: PlantId | undefined;
  readonly type: LoggedActionType;
  readonly anomalySlug: string | undefined;
  readonly date: CalendarDate;
  readonly recordedAt: Date;
};

/** One entry of the log, which an id alone does not tell: it can be reused. */
export type LoggedEntry = LoggedAction & { readonly id: string };

/** What tells one entry from a later one recorded with its id. */
export type LoggedEntryKey = Pick<LoggedEntry, 'id' | 'recordedAt'>;

export type WorkedCrop = {
  readonly id: PlantInstanceId;
  readonly plantId: PlantId;
  readonly bedId: BedId;
  bedOn(day: CalendarDate): BedId | undefined;
  isLiving(): boolean;
  countsAsGrowing(): boolean;
  wasRemovedBefore(instant: Date): boolean;
};

export type WorkPlace =
  | { readonly scope: 'bed'; readonly bedId: BedId; readonly plantId?: PlantId }
  | { readonly scope: 'anySpeciesOfBed'; readonly bedId: BedId }
  | { readonly scope: 'instance'; readonly plantInstanceId: PlantInstanceId }
  /** One entry that reached all these crops, never several entries together. */
  | {
      readonly scope: 'crops';
      readonly plantInstanceIds: readonly PlantInstanceId[];
    };
