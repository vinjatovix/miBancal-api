import {
  type CropStart,
  type CropStartChange,
  concernsTheLog
} from '../../../PlantInstances/domain/entities/types/index.js';
import { MAX_CROP_SET } from '../../../shared/domain/cropSet.js';
import type { CultivationLogEntry } from '../entities/CultivationLogEntry.js';
import type {
  CropSnapshot,
  CultivationLogType
} from '../entities/types/index.js';

export type NewCropStart = CropStart & {
  readonly recordedBy: string;
  readonly crops: readonly CropSnapshot[];
};

export type CropStartChanges = {
  readonly created: readonly NewCropStart[];
  readonly changed: readonly CultivationLogEntry[];
  readonly deleted: readonly CultivationLogEntry[];
};

type JoiningCrop = CropStart & {
  readonly recordedBy: string;
  readonly crop: CropSnapshot;
};

type LoggedStart = Pick<CropStart, 'bedId' | 'day'> & {
  readonly type: CultivationLogType;
  readonly nursery?: string | undefined;
};

type StartPlace = LoggedStart & { readonly recordedBy: string | undefined };

const startKey = ({ type, bedId, day, nursery }: LoggedStart): string =>
  JSON.stringify([type, bedId, day.toString(), nursery]);

const placeKey = (place: StartPlace): string =>
  JSON.stringify([startKey(place), place.recordedBy]);

const newEntryKey = (joiner: JoiningCrop): string =>
  joiner.type === 'seedlingPlanting'
    ? JSON.stringify([placeKey(joiner), joiner.crop.plantId])
    : placeKey(joiner);

const groupedBy = <T>(
  items: readonly T[],
  keyOf: (item: T) => string
): Map<string, T[]> => {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }

  return groups;
};

const earliestFirst = (
  one: CultivationLogEntry,
  other: CultivationLogEntry
): number =>
  one.recordedAt.getTime() - other.recordedAt.getTime() ||
  one.id.localeCompare(other.id);

class StartRoster {
  private readonly crops: Map<string, CropSnapshot>;
  private species: ReadonlySet<string> | undefined;
  private hasChanged = false;

  constructor(readonly entry: CultivationLogEntry) {
    this.crops = new Map(
      entry.cropsSnapshot.map((crop) => [crop.plantInstanceId, crop])
    );
  }

  get isEmpty(): boolean {
    return this.crops.size === 0;
  }

  get place(): StartPlace {
    const { type, bedId, date, nursery, recordedBy } = this.entry;

    return { type, bedId, day: date, nursery, recordedBy };
  }

  tells(start: CropStart): boolean {
    return startKey(this.place) === startKey(start);
  }

  authorFor({ type }: CropStart): string | undefined {
    return this.entry.type === type ? this.entry.recordedBy : undefined;
  }

  leave(cropId: string): void {
    this.hasChanged = this.crops.delete(cropId) || this.hasChanged;
    this.species = undefined;
  }

  accepts({ plantId }: CropSnapshot): boolean {
    this.species ??= new Set(
      [...this.crops.values()].map((crop) => crop.plantId)
    );

    return this.crops.size < MAX_CROP_SET && this.species.has(plantId);
  }

  join(crop: CropSnapshot): void {
    this.crops.set(crop.plantInstanceId, crop);
    this.hasChanged = true;
  }

  changedEntry(): CultivationLogEntry[] {
    return this.hasChanged && !this.isEmpty
      ? [this.entry.withCrops([...this.crops.values()])]
      : [];
  }
}

const rosterByCrop = (
  rosters: readonly StartRoster[]
): Map<string, StartRoster> =>
  new Map(
    rosters.flatMap((roster) =>
      roster.entry.cropsSnapshot.map(
        ({ plantInstanceId }) => [plantInstanceId, roster] as const
      )
    )
  );

const leaveRosters = (
  rosters: readonly StartRoster[],
  changes: readonly CropStartChange[],
  actor: string
): JoiningCrop[] => {
  const holding = rosterByCrop(rosters);

  return changes.flatMap(({ cropId, plantId, after }) => {
    const roster = holding.get(cropId);
    if (after !== undefined && roster?.tells(after)) return [];
    roster?.leave(cropId);

    return after === undefined
      ? []
      : [
          {
            ...after,
            recordedBy: roster?.authorFor(after) ?? actor,
            crop: { plantInstanceId: cropId, plantId }
          }
        ];
  });
};

const newStartsOf = (crops: readonly JoiningCrop[]): NewCropStart[] =>
  [...groupedBy(crops, newEntryKey).values()].flatMap((group) =>
    Array.from({ length: Math.ceil(group.length / MAX_CROP_SET) }, (_, index) =>
      group.slice(index * MAX_CROP_SET, (index + 1) * MAX_CROP_SET)
    ).flatMap((part) => {
      const [first] = part;
      if (first === undefined) return [];
      const { crop: _crop, ...start } = first;

      return [{ ...start, crops: part.map(({ crop }) => crop) }];
    })
  );

/**
 * What has to be written so that the starts of the log name again the crops
 * that are confirmed. `entries` holds those of every bed and day of the
 * changes, before and after.
 */
export const cropStartChanges = (
  entries: readonly CultivationLogEntry[],
  crops: readonly CropStartChange[],
  actor: string
): CropStartChanges => {
  const rosters = entries
    .toSorted(earliestFirst)
    .map((entry) => new StartRoster(entry));
  const joining = leaveRosters(rosters, crops.filter(concernsTheLog), actor);

  const rostersAt = groupedBy(rosters, ({ place }) => placeKey(place));
  const withoutEntry = joining.filter((joiner) => {
    const roster = rostersAt
      .get(placeKey(joiner))
      ?.find((candidate) => candidate.accepts(joiner.crop));
    roster?.join(joiner.crop);

    return roster === undefined;
  });

  return {
    created: newStartsOf(withoutEntry),
    changed: rosters.flatMap((roster) => roster.changedEntry()),
    deleted: rosters.filter(({ isEmpty }) => isEmpty).map(({ entry }) => entry)
  };
};
