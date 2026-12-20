import type { PlantInstance } from '../../../PlantInstances/domain/entities/PlantInstance.js';
import { PRESENCE_END_REASONS } from '../../../PlantInstances/domain/entities/types/index.js';
import type { PlantInstanceRepository } from '../../../PlantInstances/domain/repositories/interfaces/PlantInstanceRepository.js';
import type { Reminder } from '../../domain/entities/Reminder.js';
import type { LoggedAction, WorkedCrop } from '../../domain/LoggedAction.js';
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
    const { crops, pending } =
      action.plantInstanceId === undefined
        ? await this.placeOfBed(action, ownerId)
        : await this.placeOfCrop(action.plantInstanceId, ownerId);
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

  private async placeOfCrop(
    cropId: string,
    ownerId: string
  ): Promise<WorkedPlace> {
    const crop = await this.plantInstanceRepository.findOwnedById(
      cropId,
      ownerId
    );
    if (crop === null) return { crops: [], pending: [] };

    return {
      crops: [crop],
      pending: await this.reminderRepository.findPendingForCrops(ownerId, [
        cropId
      ])
    };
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
