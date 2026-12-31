import type { CalendarDate } from '../../../../../shared/domain/value-objects/CalendarDate.js';
import type { BedId } from '../../../Beds/domain/BedId.js';
import type { PlantInstanceId } from '../../../PlantInstances/domain/PlantInstanceId.js';
import type { PlantId } from '../../../Plants/domain/PlantId.js';
import {
  isMove,
  type LoggedAction,
  type WorkedCrop,
  type WorkPlace
} from '../LoggedAction.js';
import type { ReminderTarget } from '../value-objects/ReminderTarget.js';

type CropGroup = readonly PlantInstanceId[];

type WorkMoment = Pick<LoggedAction, 'date' | 'recordedAt'>;

const onlyOneOf = <T>(values: readonly T[]): T | undefined => {
  const [first, ...others] = new Set(values);

  return others.length === 0 ? first : undefined;
};

const placesInBed = (
  bedId: BedId,
  plantId: PlantId | undefined
): WorkPlace[] => [
  { scope: 'bed', bedId },
  ...(plantId === undefined
    ? []
    : [{ scope: 'bed', bedId, plantId } satisfies WorkPlace])
];

const placesNaming = (group: CropGroup): WorkPlace[] => {
  const [first, ...others] = group;

  return [
    ...(first === undefined || others.length > 0
      ? []
      : [{ scope: 'instance', plantInstanceId: first } satisfies WorkPlace]),
    { scope: 'crops', plantInstanceIds: group }
  ];
};

const withoutRepeats = (places: readonly WorkPlace[]): WorkPlace[] => [
  ...new Map(places.map((place) => [JSON.stringify(place), place])).values()
];

/**
 * Tells which work serves a reminder. Its needed crops come in one group, or in
 * two when none lives any more; to reach one of them whole is enough.
 */
export class WorkCoverage {
  private readonly crops: ReadonlyMap<PlantInstanceId, WorkedCrop>;

  constructor(crops: readonly WorkedCrop[]) {
    this.crops = new Map(crops.map((crop) => [crop.id, crop]));
  }

  covers(action: LoggedAction, target: ReminderTarget): boolean {
    const { namedCropIds } = action;

    if (namedCropIds !== undefined) {
      return this.coversByName(action, new Set(namedCropIds), target);
    }

    return target.scope === 'bed'
      ? this.coversBed(action, target)
      : this.coversSet(action, target);
  }

  /** Where other work of the same day and type would have covered the target. */
  placesCovering(
    target: ReminderTarget,
    action: Pick<LoggedAction, 'type' | 'date' | 'recordedAt'>
  ): WorkPlace[] {
    const groups = this.neededCrops(target, action);

    if (target.scope === 'crops') {
      return withoutRepeats([
        ...groups.flatMap((group) => this.placesHolding(group, action.date)),
        ...groups.flatMap(placesNaming)
      ]);
    }

    return withoutRepeats([
      ...this.placesCoveringBed(target.bedId, groups, action.date),
      ...(isMove(action.type) ? [] : groups.flatMap(placesNaming))
    ]);
  }

  // The bed of a move is where the crop arrived, not the bed it left. The move
  // itself completes the reminders of several crops, so its entry must not.
  private coversByName(
    action: LoggedAction,
    named: ReadonlySet<PlantInstanceId>,
    target: ReminderTarget
  ): boolean {
    const isMoveEntry = isMove(action.type);
    const isElsewhere =
      target.scope === 'bed' && (isMoveEntry || action.bedId !== target.bedId);

    return (
      !isElsewhere &&
      this.neededCrops(target, action).some(
        (group) =>
          (!isMoveEntry || group.length === 1) &&
          group.every((id) => named.has(id))
      )
    );
  }

  private coversBed(action: LoggedAction, target: ReminderTarget): boolean {
    const { bedId, plantId, date } = action;
    if (bedId !== target.bedId) return false;
    if (plantId === undefined || !this.hadGrowth(bedId, date)) return true;

    return this.neededCrops(target, action).some((group) =>
      group.every((id) => this.crops.get(id)?.plantId === plantId)
    );
  }

  private coversSet(action: LoggedAction, target: ReminderTarget): boolean {
    const { bedId, plantId, date } = action;

    return this.neededCrops(target, action).some((group) =>
      group.every((id) => {
        const crop = this.crops.get(id);

        return (
          crop?.bedOn(date) === bedId &&
          (plantId === undefined || crop.plantId === plantId)
        );
      })
    );
  }

  private neededCrops(
    { plantInstanceIds, bedId }: ReminderTarget,
    moment: WorkMoment
  ): CropGroup[] {
    return this.needed(
      plantInstanceIds ?? this.cropsIn(bedId, moment.date),
      moment
    );
  }

  private needed(crops: CropGroup, { recordedAt }: WorkMoment): CropGroup[] {
    const grew = crops.filter((id) => this.grew(id));
    const remaining = crops.filter((id) => this.remains(id, recordedAt));
    const living = grew.filter((id) => this.remains(id, recordedAt));
    if (living.length > 0) return [living];

    const groups = [grew, remaining].filter(({ length }) => length > 0);
    if (groups.length > 0) return groups;

    return crops.length === 0 ? [] : [crops];
  }

  // A crop that is no longer stored tells nothing, so it is still needed.
  private grew(id: PlantInstanceId): boolean {
    return this.crops.get(id)?.countsAsGrowing() ?? true;
  }

  private remains(id: PlantInstanceId, recordedAt: Date): boolean {
    return this.crops.get(id)?.wasRemovedBefore(recordedAt) !== true;
  }

  private cropsIn(bedId: BedId, day: CalendarDate): CropGroup {
    return [...this.crops.values()]
      .filter((crop) => crop.bedOn(day) === bedId)
      .map(({ id }) => id);
  }

  private hadGrowth(bedId: BedId, day: CalendarDate): boolean {
    return this.cropsIn(bedId, day).some((id) => this.grew(id));
  }

  private speciesOf(group: CropGroup): PlantId | undefined {
    return onlyOneOf(group.map((id) => this.crops.get(id)?.plantId));
  }

  // Where nothing grew, work on any species covers the bed, also on one that
  // no crop of the bed has.
  private placesCoveringBed(
    bedId: BedId,
    groups: readonly CropGroup[],
    day: CalendarDate
  ): WorkPlace[] {
    return this.hadGrowth(bedId, day)
      ? groups.flatMap((group) => placesInBed(bedId, this.speciesOf(group)))
      : [
          { scope: 'bed', bedId },
          { scope: 'anySpeciesOfBed', bedId }
        ];
  }

  private placesHolding(group: CropGroup, day: CalendarDate): WorkPlace[] {
    const bedId = onlyOneOf(group.map((id) => this.crops.get(id)?.bedOn(day)));

    return bedId === undefined ? [] : placesInBed(bedId, this.speciesOf(group));
  }
}
