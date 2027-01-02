import type { CalendarDate } from '../../../../../shared/domain/value-objects/CalendarDate.js';
import type { BedId } from '../../../Beds/domain/BedId.js';
import type { BedRepository } from '../../../Beds/domain/repositories/interfaces/BedRepository.js';
import type { PlantId } from '../../../Plants/domain/PlantId.js';
import type { PlantRepository } from '../../../Plants/domain/repositories/interfaces/PlantRepository.js';
import type { Reminder } from '../../domain/entities/Reminder.js';
import type { LoggedEntry, WorkedCrop } from '../../domain/LoggedAction.js';
import { randomReminderId } from '../../domain/ReminderId.js';
import type { ReminderRepository } from '../../domain/repositories/interfaces/ReminderRepository.js';
import {
  followUpDay,
  LaterWorkRule,
  latestWorkDay
} from '../../domain/services/followUpDay.js';
import {
  byAgendaOrder,
  type CompletedTarget
} from '../../domain/services/remindersCompletedBy.js';
import type { ReminderTarget } from '../../domain/value-objects/ReminderTarget.js';
import type { LoggedWorkLedger } from './LoggedWorkLedger.js';
import type { LoggedWork } from './LoggedWorkReader.js';

export type NextWateringPlannerDependencies = {
  bedRepository: BedRepository;
  plantRepository: PlantRepository;
  reminderRepository: ReminderRepository;
  loggedWorkLedger: LoggedWorkLedger;
  clock: () => Date;
};

export type CompletedWaterings = {
  entry: LoggedEntry;
  ownerId: string;
  work: LoggedWork;
  groups: readonly CompletedTarget[];
  laterWork: readonly LoggedEntry[];
  laterWorkRule: LaterWorkRule;
};

type NextWatering = {
  previous: Reminder;
  target: ReminderTarget;
  countedFrom: CalendarDate;
  crops: readonly WorkedCrop[];
};

type Catalog = {
  activeBeds: ReadonlySet<BedId>;
  intervals: ReadonlyMap<PlantId, number>;
};

const lastDue = ({ completed }: CompletedTarget): Reminder | undefined =>
  [...completed].sort(byAgendaOrder).at(-1);

const withoutRepeats = <T>(values: readonly T[]): T[] => [...new Set(values)];

export class NextWateringPlanner {
  private readonly bedRepository: BedRepository;
  private readonly plantRepository: PlantRepository;
  private readonly reminderRepository: ReminderRepository;
  private readonly loggedWorkLedger: LoggedWorkLedger;
  private readonly clock: () => Date;

  constructor({
    bedRepository,
    plantRepository,
    reminderRepository,
    loggedWorkLedger,
    clock
  }: NextWateringPlannerDependencies) {
    this.bedRepository = bedRepository;
    this.plantRepository = plantRepository;
    this.reminderRepository = reminderRepository;
    this.loggedWorkLedger = loggedWorkLedger;
    this.clock = clock;
  }

  async plan(watered: CompletedWaterings): Promise<Reminder[]> {
    const wanted = await this.wantedNext(watered);
    if (wanted.length === 0) return [];

    const catalog = await this.catalogFor(wanted, watered.ownerId);
    const next = wanted.flatMap((watering) =>
      this.followUpOf(watering, catalog)
    );
    for (const reminder of next) {
      await this.reminderRepository.create(reminder); // NOSONAR: MongoDB client sessions cannot execute concurrent operations within a transaction
    }

    return next;
  }

  private async wantedNext(
    watered: CompletedWaterings
  ): Promise<NextWatering[]> {
    const { groups, work } = watered;
    const living = work.crops.filter((crop) => crop.isLiving());
    const latestFirst = groups
      .flatMap(({ target, completed }) => {
        const previous = lastDue({ target, completed });
        return previous === undefined ? [] : [{ target, previous }];
      })
      .sort((left, right) => byAgendaOrder(right.previous, left.previous));
    const wanted: NextWatering[] = [];

    for (const { target, previous } of latestFirst) {
      if (this.isPlannedAfterWork(target, watered)) continue;

      const countedFrom = await this.dayToCountFrom(target, watered); // NOSONAR: MongoDB client sessions cannot execute concurrent operations within a transaction
      if (countedFrom === undefined) continue;

      const next = this.nextTargets(target, living).filter(
        (candidate) =>
          !this.isPlannedAfterWork(candidate, watered) &&
          !wanted.some((other) => other.target.isSameAs(candidate))
      );
      wanted.push(
        ...next.map((candidate) => ({
          previous,
          target: candidate,
          countedFrom,
          crops: this.cropsOf(candidate, living)
        }))
      );
    }

    return wanted;
  }

  private isPlannedAfterWork(
    target: ReminderTarget,
    { entry, work }: CompletedWaterings
  ): boolean {
    return work.pending.some(
      (reminder) =>
        reminder.status === 'pending' &&
        reminder.type === entry.type &&
        entry.date.isBefore(reminder.scheduledDate) &&
        reminder.target.isSameAs(target)
    );
  }

  private async dayToCountFrom(
    target: ReminderTarget,
    { entry, work, laterWork, laterWorkRule }: CompletedWaterings
  ): Promise<CalendarDate | undefined> {
    const sameTarget = laterWork.filter((later) =>
      work.coverage.covers(later, target)
    );
    if (laterWorkRule === LaterWorkRule.COUNTS_FROM_LATEST) {
      return latestWorkDay(entry, sameTarget);
    }

    const answered: { action: LoggedEntry; reacted: boolean }[] = [];

    for (const action of sameTarget) {
      const reacted = await this.loggedWorkLedger.hasReactedTo(action); // NOSONAR: MongoDB client sessions cannot execute concurrent operations within a transaction
      answered.push({ action, reacted });
    }

    return followUpDay(entry, answered);
  }

  private nextTargets(
    target: ReminderTarget,
    living: readonly WorkedCrop[]
  ): ReminderTarget[] {
    return target.scope === 'bed' ? [target] : target.keeping(living);
  }

  private cropsOf(
    target: ReminderTarget,
    living: readonly WorkedCrop[]
  ): WorkedCrop[] {
    const { bedId, plantInstanceIds } = target;

    return living.filter((crop) =>
      plantInstanceIds === undefined
        ? crop.bedId === bedId
        : plantInstanceIds.includes(crop.id)
    );
  }

  private async catalogFor(
    wanted: readonly NextWatering[],
    ownerId: string
  ): Promise<Catalog> {
    const beds = await this.bedRepository.findOwnedActiveByIds(
      withoutRepeats(wanted.map(({ target }) => target.bedId)),
      ownerId
    );
    const plants = await this.plantRepository.findByIds(
      withoutRepeats(
        wanted.flatMap(({ crops }) => crops.map(({ plantId }) => plantId))
      )
    );

    return {
      activeBeds: new Set(beds.map(({ id }) => id)),
      intervals: new Map(
        plants.flatMap(({ id, knowledge }) =>
          knowledge.wateringIntervalInDays === undefined
            ? []
            : [[id, knowledge.wateringIntervalInDays] as const]
        )
      )
    };
  }

  private followUpOf(
    { previous, target, countedFrom, crops }: NextWatering,
    { activeBeds, intervals }: Catalog
  ): Reminder[] {
    const days = crops
      .map(({ plantId }) => intervals.get(plantId))
      .filter((interval) => interval !== undefined);
    if (!activeBeds.has(target.bedId) || days.length === 0) return [];

    return [
      previous.followUp(
        {
          id: randomReminderId(),
          target,
          scheduledDate: countedFrom.addDays(Math.min(...days))
        },
        this.clock()
      )
    ];
  }
}
