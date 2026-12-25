import { requireOneOf } from '../../../../../shared/domain/utils/requireOneOf.js';
import {
  DomainConflictException,
  DomainNotFoundException,
  InvalidArgumentException
} from '../../../../shared/domain/errors/index.js';
import type { BedId } from '../../../Beds/domain/BedId.js';
import type { PlantInstanceId } from '../../../PlantInstances/domain/PlantInstanceId.js';
import {
  REMINDER_SCOPES,
  type ReminderScope
} from '../entities/types/ReminderScope.js';

export const MAX_CROP_SET = 1000;

export type ReminderTargetPrimitives =
  | { scope: 'bed'; bedId: string }
  | { scope: 'crops'; bedId: string; plantInstanceIds: string[] };

export type StoredReminderTarget = {
  scope: ReminderScope;
  bedId: BedId;
  plantInstanceIds?: readonly PlantInstanceId[];
};

export type CropView = {
  id: PlantInstanceId;
  bedId: BedId;
  growing: boolean;
};

export type CropRelease =
  | { kind: 'untouched' }
  | { kind: 'shrunk'; target: ReminderTarget }
  | { kind: 'emptied' };

export type CropHome = Pick<CropView, 'id' | 'bedId'>;

type TargetState =
  | { scope: 'bed'; bedId: BedId }
  | {
      scope: 'crops';
      bedId: BedId;
      plantInstanceIds: readonly PlantInstanceId[];
    };

type CropEntry = CropView | undefined;

const SET_FIELD = 'plantInstanceIds';

const UNTOUCHED: CropRelease = { kind: 'untouched' };

const rejectSet = (rule: string): never => {
  throw new InvalidArgumentException(`${SET_FIELD} ${rule}`, {
    [SET_FIELD]: rule
  });
};

const indexesWhere = <T>(
  items: readonly T[],
  matches: (item: T) => boolean
): number[] => items.flatMap((item, index) => (matches(item) ? [index] : []));

const keyedByIndex = (
  indexes: readonly number[],
  rule: string
): Record<string, string> =>
  Object.fromEntries(indexes.map((index) => [`${SET_FIELD}.${index}`, rule]));

const idsAt = (
  ids: readonly PlantInstanceId[],
  indexes: readonly number[]
): string => indexes.map((index) => ids[index]).join(', ');

const repeatedIndexes = (ids: readonly string[]): number[] => {
  const seen = new Set<string>();

  return indexesWhere(ids, (id) => {
    if (seen.has(id)) return true;
    seen.add(id);
    return false;
  });
};

const assertSetSize = (ids: readonly PlantInstanceId[]): void => {
  if (ids.length === 0) rejectSet('must hold at least one crop');
  if (ids.length > MAX_CROP_SET) {
    rejectSet(`must hold at most ${MAX_CROP_SET} crops`);
  }
};

const assertNoRepeat = (ids: readonly PlantInstanceId[]): void => {
  const repeats = repeatedIndexes(ids);
  if (repeats.length === 0) return;

  throw new InvalidArgumentException(
    `Crops are repeated: ${idsAt(ids, repeats)}`,
    keyedByIndex(repeats, 'is repeated')
  );
};

const assertValidSet = (ids: readonly PlantInstanceId[]): void => {
  assertSetSize(ids);
  assertNoRepeat(ids);
};

const haveSameCrops = (
  left: readonly PlantInstanceId[],
  right: readonly PlantInstanceId[]
): boolean => {
  const held = new Set(left);

  return left.length === right.length && right.every((id) => held.has(id));
};

const rejectMissing = (
  requested: readonly PlantInstanceId[],
  entries: readonly CropEntry[]
): void => {
  const missing = indexesWhere(entries, (entry) => entry === undefined);
  if (missing.length === 0) return;

  throw new DomainNotFoundException(
    `Crops not found: ${idsAt(requested, missing)}`,
    keyedByIndex(missing, 'not found')
  );
};

const rejectElsewhere = (
  requested: readonly PlantInstanceId[],
  entries: readonly CropEntry[],
  bedId: BedId
): void => {
  const elsewhere = indexesWhere(
    entries,
    (entry) => entry !== undefined && entry.bedId !== bedId
  );
  if (elsewhere.length === 0) return;

  throw new InvalidArgumentException(
    `Crops must live in the reminder bed: ${idsAt(requested, elsewhere)}`,
    keyedByIndex(elsewhere, 'must live in the reminder bed')
  );
};

const rejectNotGrowing = (
  requested: readonly PlantInstanceId[],
  entries: readonly CropEntry[]
): void => {
  const notGrowing = indexesWhere(
    entries,
    (entry) => entry !== undefined && !entry.growing
  );
  if (notGrowing.length === 0) return;

  throw new DomainConflictException(
    `Crops no longer grow: they are harvested or dead: ${idsAt(requested, notGrowing)}`,
    keyedByIndex(notGrowing, 'no longer grows: it is harvested or dead')
  );
};

export class ReminderTarget {
  private constructor(private readonly state: TargetState) {}

  static bed(bedId: BedId): ReminderTarget {
    return new ReminderTarget({ scope: 'bed', bedId });
  }

  static crops(
    bedId: BedId,
    requested: readonly PlantInstanceId[],
    found: readonly CropView[]
  ): ReminderTarget {
    assertValidSet(requested);

    const byId = new Map(found.map((crop) => [crop.id, crop]));
    const entries = requested.map((id) => byId.get(id));

    rejectMissing(requested, entries);
    rejectElsewhere(requested, entries, bedId);
    rejectNotGrowing(requested, entries);

    return ReminderTarget.ofCrops(bedId, requested);
  }

  static fromPrimitives(stored: StoredReminderTarget): ReminderTarget {
    const scope = requireOneOf(REMINDER_SCOPES, stored.scope, 'scope');

    switch (scope) {
      case 'bed':
        return ReminderTarget.storedBed(stored);
      case 'crops':
        return ReminderTarget.storedCrops(stored);
    }
  }

  private static storedBed(stored: StoredReminderTarget): ReminderTarget {
    if (stored.plantInstanceIds !== undefined) {
      rejectSet('must be absent when the scope is bed');
    }

    return ReminderTarget.bed(stored.bedId);
  }

  private static storedCrops(stored: StoredReminderTarget): ReminderTarget {
    if (stored.plantInstanceIds === undefined) {
      return rejectSet('is required when the scope is crops');
    }

    assertValidSet(stored.plantInstanceIds);

    return ReminderTarget.ofCrops(stored.bedId, stored.plantInstanceIds);
  }

  private static ofCrops(
    bedId: BedId,
    plantInstanceIds: readonly PlantInstanceId[]
  ): ReminderTarget {
    return new ReminderTarget({
      scope: 'crops',
      bedId,
      plantInstanceIds: Object.freeze([...plantInstanceIds])
    });
  }

  get scope(): ReminderScope {
    return this.state.scope;
  }

  get bedId(): BedId {
    return this.state.bedId;
  }

  get plantInstanceIds(): readonly PlantInstanceId[] | undefined {
    return this.state.scope === 'crops'
      ? this.state.plantInstanceIds
      : undefined;
  }

  /** Crops move: the bed a set was planned in does not tell two sets apart. */
  isSameAs(other: ReminderTarget): boolean {
    if (this.state.scope === 'bed') {
      return other.scope === 'bed' && other.bedId === this.state.bedId;
    }

    return (
      other.plantInstanceIds !== undefined &&
      haveSameCrops(this.state.plantInstanceIds, other.plantInstanceIds)
    );
  }

  /** The crops of the set among `crops`, as one target per bed they live in. */
  keeping(crops: readonly CropHome[]): ReminderTarget[] {
    const homes = new Map(crops.map(({ id, bedId }) => [id, bedId]));
    const cropsByBed = new Map<BedId, PlantInstanceId[]>();

    for (const id of this.plantInstanceIds ?? []) {
      const bedId = homes.get(id);
      if (bedId === undefined) continue;
      cropsByBed.set(bedId, [...(cropsByBed.get(bedId) ?? []), id]);
    }

    return [...cropsByBed].map(([bedId, ids]) =>
      ReminderTarget.ofCrops(bedId, ids)
    );
  }

  release(cropIds: readonly string[]): CropRelease {
    if (this.state.scope === 'bed') return UNTOUCHED;

    const released = new Set(cropIds);
    const held = this.state.plantInstanceIds;
    const remaining = held.filter((id) => !released.has(id));

    if (remaining.length === held.length) return UNTOUCHED;
    if (remaining.length === 0) return { kind: 'emptied' };

    return {
      kind: 'shrunk',
      target: ReminderTarget.ofCrops(this.state.bedId, remaining)
    };
  }

  toPrimitives(): ReminderTargetPrimitives {
    const { state } = this;

    if (state.scope === 'bed') return { scope: 'bed', bedId: state.bedId };

    return {
      scope: 'crops',
      bedId: state.bedId,
      plantInstanceIds: [...state.plantInstanceIds]
    };
  }
}
