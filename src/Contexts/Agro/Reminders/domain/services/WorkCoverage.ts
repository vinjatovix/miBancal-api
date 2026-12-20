import type { CalendarDate } from '../../../../../shared/domain/value-objects/CalendarDate.js';
import type { BedId } from '../../../Beds/domain/BedId.js';
import type { PlantInstanceId } from '../../../PlantInstances/domain/PlantInstanceId.js';
import type { PlantId } from '../../../Plants/domain/PlantId.js';
import type { LoggedAction, WorkedCrop, WorkPlace } from '../LoggedAction.js';
import type { ReminderTarget } from '../value-objects/ReminderTarget.js';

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

export class WorkCoverage {
  private readonly crops: ReadonlyMap<PlantInstanceId, WorkedCrop>;

  constructor(crops: readonly WorkedCrop[]) {
    this.crops = new Map(crops.map((crop) => [crop.id, crop]));
  }

  covers(action: LoggedAction, target: ReminderTarget): boolean {
    const { plantInstanceIds } = target;

    if (action.scope === 'instance') {
      return (
        plantInstanceIds?.length === 1 &&
        plantInstanceIds[0] === action.plantInstanceId
      );
    }

    return plantInstanceIds === undefined
      ? this.coversBed(action, target.bedId)
      : this.coversSet(action, plantInstanceIds);
  }

  placesCovering(target: ReminderTarget, day: CalendarDate): WorkPlace[] {
    const { plantInstanceIds, bedId } = target;

    return plantInstanceIds === undefined
      ? this.placesCoveringBed(bedId, day)
      : this.placesCoveringSet(plantInstanceIds, day);
  }

  private coversBed(
    { bedId, plantId, date }: LoggedAction,
    target: BedId
  ): boolean {
    if (bedId !== target) return false;
    if (plantId === undefined) return true;

    return this.speciesIn(bedId, date).every((species) => species === plantId);
  }

  private coversSet(
    { bedId, plantId, date }: LoggedAction,
    ids: readonly PlantInstanceId[]
  ): boolean {
    return ids.every((id) => {
      const crop = this.crops.get(id);

      return (
        crop?.bedOn(date) === bedId &&
        (plantId === undefined || crop.plantId === plantId)
      );
    });
  }

  private speciesIn(bedId: BedId, day: CalendarDate): PlantId[] {
    return [...this.crops.values()]
      .filter((crop) => crop.grewIn(bedId, day))
      .map((crop) => crop.plantId);
  }

  // Where nothing grew, work on any species covers the bed, also on one that
  // no crop of the bed has.
  private placesCoveringBed(bedId: BedId, day: CalendarDate): WorkPlace[] {
    const species = this.speciesIn(bedId, day);

    return species.length === 0
      ? [
          { scope: 'bed', bedId },
          { scope: 'anySpeciesOfBed', bedId }
        ]
      : placesInBed(bedId, onlyOneOf(species));
  }

  private placesCoveringSet(
    ids: readonly PlantInstanceId[],
    day: CalendarDate
  ): WorkPlace[] {
    const bedId = onlyOneOf(ids.map((id) => this.crops.get(id)?.bedOn(day)));
    const species = onlyOneOf(ids.map((id) => this.crops.get(id)?.plantId));
    const [first, ...others] = ids;

    return [
      ...(bedId === undefined ? [] : placesInBed(bedId, species)),
      ...(first === undefined || others.length > 0
        ? []
        : [{ scope: 'instance', plantInstanceId: first } satisfies WorkPlace])
    ];
  }
}
