import type { UnitOfWork } from '../../../../shared/application/interfaces/index.js';
import { ensureVersion } from '../../../../shared/application/utils/ensureVersion.js';
import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import type { PlantInstanceRepository } from '../../../PlantInstances/domain/repositories/interfaces/PlantInstanceRepository.js';
import { Reminder } from '../../domain/entities/Reminder.js';
import type { ReminderChanges } from '../../domain/entities/types/ReminderChanges.js';
import type { ReminderPrimitives } from '../../domain/entities/types/ReminderPrimitives.js';
import type { ReminderRepository } from '../../domain/repositories/interfaces/ReminderRepository.js';
import { reminderDomainMapper } from '../../mappers/reminderDomainMapper.js';
import { reminderInputMapper } from '../../mappers/reminderInputMapper.js';
import { cropViewsOf } from '../services/cropViewsOf.js';
import {
  ensureChangeable,
  openReminderToChange
} from '../services/openReminder.js';
import type { UpdateReminderInput } from './interfaces/UpdateReminderInput.js';

export type UpdateReminderDependencies = {
  reminderRepository: ReminderRepository;
  plantInstanceRepository: PlantInstanceRepository;
  gardenAccess: GardenAccess;
  unitOfWork: UnitOfWork;
  clock: () => Date;
};

type Revision = {
  readonly changes: ReminderChanges;
  readonly userId: string;
  readonly actor: string;
  readonly at: Date;
};

export class UpdateReminder {
  private readonly reminderRepository: ReminderRepository;
  private readonly plantInstanceRepository: PlantInstanceRepository;
  private readonly gardenAccess: GardenAccess;
  private readonly unitOfWork: UnitOfWork;
  private readonly clock: () => Date;

  constructor({
    reminderRepository,
    plantInstanceRepository,
    gardenAccess,
    unitOfWork,
    clock
  }: UpdateReminderDependencies) {
    this.reminderRepository = reminderRepository;
    this.plantInstanceRepository = plantInstanceRepository;
    this.gardenAccess = gardenAccess;
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(
    input: UpdateReminderInput,
    actor: string,
    expectedVersions: readonly number[]
  ): Promise<Reminder> {
    const reminder = await openReminderToChange(
      {
        reminderRepository: this.reminderRepository,
        gardenAccess: this.gardenAccess
      },
      input.id,
      input.userId
    );

    ensureVersion(reminder.version, expectedVersions, 'Reminder', input.id);

    const revision: Revision = {
      changes: reminderInputMapper.toChanges(input),
      userId: input.userId,
      actor,
      at: this.clock()
    };
    const isReopeningCropWork =
      !reminder.isPending() &&
      input.status === 'pending' &&
      reminder.target.plantInstanceIds !== undefined;

    return isReopeningCropWork
      ? this.reopenWithItsCrops(
          reminderDomainMapper.toPrimitives(reminder),
          revision
        )
      : this.revise(reminder, revision);
  }

  private async revise(
    reminder: Reminder,
    { changes, actor, at }: Revision
  ): Promise<Reminder> {
    const before = reminderDomainMapper.toPrimitives(reminder);

    reminder.revise(changes, actor, at);
    await this.write(before, reminder);

    return reminder;
  }

  /** The crops may have moved since the work was finished. */
  private reopenWithItsCrops(
    before: ReminderPrimitives,
    { changes, userId, actor, at }: Revision
  ): Promise<Reminder> {
    return this.unitOfWork.run(async () => {
      const reminder = Reminder.fromPrimitives(before);
      // Again, in the snapshot that places the reminder: a crop that left
      // meanwhile must not take it to a bed that the editor cannot open.
      await ensureChangeable(reminder, userId, this.gardenAccess);
      const crops = await this.plantInstanceRepository.findOwnedByIds(
        reminder.target.plantInstanceIds ?? [],
        reminder.userId
      );

      reminder.revise(changes, actor, at);
      const outcome = reminder.followCrops(
        cropViewsOf(reminder, new Map(crops.map((crop) => [crop.id, crop]))),
        actor,
        at
      );

      await this.write(before, reminder);
      if (outcome.kind === 'moved') await this.createAll(outcome.parts);

      return reminder;
    });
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
