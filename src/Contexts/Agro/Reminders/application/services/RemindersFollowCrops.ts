import type { CalendarDate } from '../../../../../shared/domain/value-objects/CalendarDate.js';
import type {
  CropMove,
  CropMoveFollower
} from '../../../PlantInstances/application/interfaces/CropMoveFollower.js';
import type { PlantInstance } from '../../../PlantInstances/domain/entities/PlantInstance.js';
import type { PlantInstanceRepository } from '../../../PlantInstances/domain/repositories/interfaces/PlantInstanceRepository.js';
import type { Reminder } from '../../domain/entities/Reminder.js';
import type { ReminderPrimitives } from '../../domain/entities/types/ReminderPrimitives.js';
import type { ReminderType } from '../../domain/entities/types/ReminderType.js';
import type { ReminderRepository } from '../../domain/repositories/interfaces/ReminderRepository.js';
import { remindersCompletedBy } from '../../domain/services/remindersCompletedBy.js';
import { SYSTEM_ACTOR } from '../../domain/systemActor.js';
import { writeRetryable } from '../consumers/writeRetryable.js';
import { cropViewsOf } from './cropViewsOf.js';

export type RemindersFollowCropsDependencies = {
  reminderRepository: ReminderRepository;
  plantInstanceRepository: PlantInstanceRepository;
};

export type CropWhereabouts = {
  readonly ownerId: string;
  readonly cropId: string;
  readonly at: Date;
};

type CropsById = ReadonlyMap<string, PlantInstance>;

type FollowedReminder = {
  before: ReminderPrimitives;
  reminder: Reminder;
  parts: Reminder[];
  hasMoved: boolean;
};

const followed = (
  reminder: Reminder,
  crops: CropsById,
  at: Date
): FollowedReminder => {
  const before = reminder.toPrimitives();
  const outcome = reminder.followCrops(
    cropViewsOf(reminder, crops),
    SYSTEM_ACTOR,
    at
  );

  return {
    before,
    reminder,
    parts: outcome.kind === 'moved' ? outcome.parts : [],
    hasMoved: outcome.kind === 'moved'
  };
};

const cropsHeldBy = (
  { target }: Reminder,
  crops: CropsById
): (PlantInstance | undefined)[] =>
  (target.plantInstanceIds ?? []).map((id) => crops.get(id));

const goesToSeedbed = (type: ReminderType): boolean | undefined => {
  if (type === 'prickingOut') return true;

  return type === 'transplant' ? false : undefined;
};

/**
 * The reminder of one crop is left out: the log entry of the move completes
 * it, and two reactions to one move could complete two reminders.
 */
const isWorkOfTheMove = (
  { type, target }: Reminder,
  toSeedbeds: ReadonlyMap<string, boolean>
): boolean => {
  const { plantInstanceIds = [] } = target;
  const plannedToSeedbed = goesToSeedbed(type);

  return (
    plannedToSeedbed !== undefined &&
    plantInstanceIds.length > 1 &&
    plantInstanceIds.every((id) => toSeedbeds.get(id) === plannedToSeedbed)
  );
};

const hadAlreadyMovedOn = (
  day: CalendarDate,
  reminder: Reminder,
  crops: CropsById
): boolean =>
  cropsHeldBy(reminder, crops).every(
    (crop) => crop !== undefined && crop.movesOn(day) > 1
  );

/** Takes the pending reminders of some crops to the beds where these are now. */
export class RemindersFollowCrops implements CropMoveFollower {
  private readonly reminders: ReminderRepository;
  private readonly crops: PlantInstanceRepository;

  constructor({
    reminderRepository,
    plantInstanceRepository
  }: RemindersFollowCropsDependencies) {
    this.reminders = reminderRepository;
    this.crops = plantInstanceRepository;
  }

  async follow({
    ownerId,
    crops: movedCrops,
    on,
    at
  }: CropMove): Promise<void> {
    const cropIds = movedCrops.map(({ id }) => id);
    const pending = await this.reminders.findPendingForCrops(ownerId, [
      ...cropIds
    ]);
    if (pending.length === 0) return;

    const crops = await this.cropsOf(pending, ownerId);
    const moved = pending.map((reminder) => followed(reminder, crops, at));
    const toSeedbeds = new Map(
      movedCrops.map(({ id, toSeedbed }) => [id, toSeedbed])
    );
    const plannedMoves = moved
      .flatMap(({ reminder, parts }) => [reminder, ...parts])
      .filter((reminder) => isWorkOfTheMove(reminder, toSeedbeds));
    const done = remindersCompletedBy(on, plannedMoves, (reminder) =>
      hadAlreadyMovedOn(on, reminder, crops)
    );

    for (const reminder of done.flatMap(({ completed }) => completed)) {
      reminder.completeBySystem(at);
    }

    await this.write(moved);
  }

  /**
   * Repairs the reminders that a move could not see, and completes none.
   * Returns how many were in another bed.
   */
  async align({ ownerId, cropId, at }: CropWhereabouts): Promise<number> {
    const [crop] = await this.crops.findOwnedByIds([cropId], ownerId);
    if (crop === undefined) return 0;

    const pending = await this.reminders.findPendingForCrops(ownerId, [cropId]);
    const elsewhere = pending.filter(
      ({ target }) => target.bedId !== crop.bedId
    );
    if (elsewhere.length === 0) return 0;

    const crops = await this.cropsOf(elsewhere, ownerId);
    const moved = elsewhere.map((reminder) => followed(reminder, crops, at));

    return this.write(moved);
  }

  private async cropsOf(
    reminders: readonly Reminder[],
    ownerId: string
  ): Promise<CropsById> {
    const ids = new Set(
      reminders.flatMap(({ target }) => target.plantInstanceIds ?? [])
    );
    const crops = await this.crops.findOwnedByIds([...ids], ownerId);

    return new Map(crops.map((crop) => [crop.id, crop]));
  }

  private async write(outcomes: readonly FollowedReminder[]): Promise<number> {
    const changed = outcomes.filter(
      ({ hasMoved, reminder }) => hasMoved || !reminder.isPending()
    );

    // NOSONAR: MongoDB client sessions cannot execute concurrent operations within a transaction
    for (const { before, reminder, parts } of changed) {
      await writeRetryable(this.reminders, before, reminder.toPrimitives());
      for (const part of parts) await this.reminders.create(part);
    }

    return changed.length;
  }
}
