import type { PlantInstance } from '../../../PlantInstances/domain/entities/PlantInstance.js';
import { PRESENCE_END_REASONS } from '../../../PlantInstances/domain/entities/types/index.js';
import type { PlantInstanceRepository } from '../../../PlantInstances/domain/repositories/interfaces/PlantInstanceRepository.js';
import type { Reminder } from '../../domain/entities/Reminder.js';
import {
  isMove,
  type LoggedAction,
  type WorkedCrop
} from '../../domain/LoggedAction.js';
import type { ReminderRepository } from '../../domain/repositories/interfaces/ReminderRepository.js';
import { WorkCoverage } from '../../domain/services/WorkCoverage.js';

export type LoggedWorkReaderDependencies = {
  plantInstanceRepository: PlantInstanceRepository;
  reminderRepository: ReminderRepository;
};

export type LoggedWork = {
  crops: readonly WorkedCrop[];
  coverage: WorkCoverage;
  /** Every pending reminder of the bed and the crops, covered or not. */
  pending: readonly Reminder[];
  covered: readonly Reminder[];
};

const concerns = (reminder: Reminder, action: LoggedAction): boolean => {
  if (action.type !== 'recovery') return reminder.isFulfilledBy(action);

  return (
    action.anomalySlug !== undefined &&
    reminder.isTreatmentAgainst(action.anomalySlug)
  );
};

type WorkedPlace = Pick<LoggedWork, 'crops' | 'pending'>;

const withoutRepeats = (crops: readonly PlantInstance[]): PlantInstance[] => [
  ...new Map(crops.map((crop) => [crop.id, crop])).values()
];

export class LoggedWorkReader {
  private readonly plantInstanceRepository: PlantInstanceRepository;
  private readonly reminderRepository: ReminderRepository;

  constructor({
    plantInstanceRepository,
    reminderRepository
  }: LoggedWorkReaderDependencies) {
    this.plantInstanceRepository = plantInstanceRepository;
    this.reminderRepository = reminderRepository;
  }

  async read(action: LoggedAction, ownerId: string): Promise<LoggedWork> {
    const { namedCropIds } = action;
    const { crops: worked, pending } =
      namedCropIds === undefined
        ? await this.placeOfBed(action, ownerId)
        : await this.placeOfCrops(action, namedCropIds, ownerId);
    const crops = [
      ...worked,
      ...(await this.otherCropsHeldBy(pending, worked, ownerId))
    ];
    const coverage = new WorkCoverage(crops);

    return {
      crops,
      coverage,
      pending,
      covered: pending.filter(
        (reminder) =>
          concerns(reminder, action) &&
          reminder.wasPlannedBefore(action.recordedAt) &&
          coverage.covers(action, reminder.target)
      )
    };
  }

  // A transplant never covers a bed, so the bed is not read for it.
  private async placeOfCrops(
    { type, bedId }: LoggedAction,
    cropIds: readonly string[],
    ownerId: string
  ): Promise<WorkedPlace> {
    const named = await this.plantInstanceRepository.findOwnedByIds(
      [...cropIds],
      ownerId
    );
    if (named.length === 0) return { crops: [], pending: [] };

    const cropReminders = await this.reminderRepository.findPendingForCrops(
      ownerId,
      named.map(({ id }) => id)
    );
    const bedReminders = isMove(type)
      ? []
      : await this.reminderRepository.findPendingForBed(ownerId, bedId);
    const neighbours =
      bedReminders.length === 0 ? [] : await this.cropsEverIn(bedId, ownerId);

    return {
      crops: withoutRepeats([...named, ...neighbours]),
      pending: [...bedReminders, ...cropReminders]
    };
  }

  private async otherCropsHeldBy(
    reminders: readonly Reminder[],
    known: readonly WorkedCrop[],
    ownerId: string
  ): Promise<PlantInstance[]> {
    const knownIds = new Set(known.map(({ id }) => id));
    const others = new Set(
      reminders
        .flatMap(({ target }) => target.plantInstanceIds ?? [])
        .filter((id) => !knownIds.has(id))
    );

    return others.size === 0
      ? []
      : this.plantInstanceRepository.findOwnedByIds([...others], ownerId);
  }

  private async placeOfBed(
    { bedId, date }: LoggedAction,
    ownerId: string
  ): Promise<WorkedPlace> {
    const crops = await this.cropsEverIn(bedId, ownerId);
    const thereThatDay = crops
      .filter((crop) => crop.bedOn(date) === bedId)
      .map((crop) => crop.id);

    const bedReminders = await this.reminderRepository.findPendingForBed(
      ownerId,
      bedId
    );
    const cropReminders = await this.reminderRepository.findPendingForCrops(
      ownerId,
      thereThatDay
    );

    return { crops, pending: [...bedReminders, ...cropReminders] };
  }

  private async cropsEverIn(
    bedId: string,
    ownerId: string
  ): Promise<PlantInstance[]> {
    const active = await this.plantInstanceRepository.findActiveByBedIds(
      [bedId],
      ownerId
    );
    const left = await this.plantInstanceRepository.findEndedStaySources({
      userId: ownerId,
      bedIds: [bedId],
      includedPresenceEndReasons: PRESENCE_END_REASONS
    });

    return withoutRepeats([...active, ...left]);
  }
}
