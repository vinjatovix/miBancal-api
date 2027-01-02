import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import type { PlantInstance } from '../../../PlantInstances/domain/entities/PlantInstance.js';
import type { PlantInstanceRepository } from '../../../PlantInstances/domain/repositories/interfaces/PlantInstanceRepository.js';
import type { Reminder } from '../../domain/entities/Reminder.js';
import type { ReminderChanges } from '../../domain/entities/types/ReminderChanges.js';
import type { ReminderPrimitives } from '../../domain/entities/types/ReminderPrimitives.js';
import type { ReminderRepository } from '../../domain/repositories/interfaces/ReminderRepository.js';
import { reminderDomainMapper } from '../../mappers/reminderDomainMapper.js';
import { cropViewsOf } from './cropViewsOf.js';
import { ensureChangeable } from './openReminder.js';

export type ReminderReopenerDependencies = {
  reminderRepository: ReminderRepository;
  plantInstanceRepository: PlantInstanceRepository;
  gardenAccess: GardenAccess;
};

export type Reopening = {
  readonly before: ReminderPrimitives;
  readonly changes: ReminderChanges & { readonly status: 'pending' };
  readonly userId: string;
  readonly actor: string;
  readonly at: Date;
};

export class ReminderReopener {
  private readonly reminderRepository: ReminderRepository;
  private readonly plantInstanceRepository: PlantInstanceRepository;
  private readonly gardenAccess: GardenAccess;

  constructor({
    reminderRepository,
    plantInstanceRepository,
    gardenAccess
  }: ReminderReopenerDependencies) {
    this.reminderRepository = reminderRepository;
    this.plantInstanceRepository = plantInstanceRepository;
    this.gardenAccess = gardenAccess;
  }

  /**
   * Call it inside a unit of work, which may run it again: each attempt starts
   * from `before`. The crops may have moved since the work was finished.
   */
  async reopen({
    before,
    changes,
    userId,
    actor,
    at
  }: Reopening): Promise<Reminder> {
    const reminder = reminderDomainMapper.fromPrimitives(before);
    // Again, in the snapshot that places the reminder: a crop that left
    // meanwhile must not take it to a bed that the editor cannot open.
    await ensureChangeable(reminder, userId, this.gardenAccess);
    const crops = await this.cropsOf(reminder);

    reminder.revise(changes, actor, at);
    const outcome = reminder.followCrops(
      cropViewsOf(reminder, crops),
      actor,
      at
    );

    await this.write(before, reminder);
    if (outcome.kind === 'moved') await this.createAll(outcome.parts);

    return reminder;
  }

  private async cropsOf({
    target,
    userId: ownerId
  }: Reminder): Promise<ReadonlyMap<string, PlantInstance>> {
    const { plantInstanceIds } = target;
    const crops =
      plantInstanceIds === undefined
        ? []
        : await this.plantInstanceRepository.findOwnedByIds(
            plantInstanceIds,
            ownerId
          );

    return new Map(crops.map((crop) => [crop.id, crop]));
  }

  private async write(
    before: ReminderPrimitives,
    reminder: Reminder
  ): Promise<void> {
    reminder.syncVersion(
      await this.reminderRepository.updateWithDiff(
        before,
        reminderDomainMapper.toPrimitives(reminder)
      )
    );
  }

  private async createAll(parts: readonly Reminder[]): Promise<void> {
    // NOSONAR: MongoDB client sessions cannot execute concurrent operations within a transaction
    for (const part of parts) await this.reminderRepository.create(part);
  }
}
