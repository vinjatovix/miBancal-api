import type { UnitOfWork } from '../../../../shared/application/interfaces/index.js';
import { ensureVersion } from '../../../../shared/application/utils/ensureVersion.js';
import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import type { Reminder } from '../../domain/entities/Reminder.js';
import type { ReminderChanges } from '../../domain/entities/types/ReminderChanges.js';
import type { ReminderRepository } from '../../domain/repositories/interfaces/ReminderRepository.js';
import { reminderDomainMapper } from '../../mappers/reminderDomainMapper.js';
import { reminderInputMapper } from '../../mappers/reminderInputMapper.js';
import { openReminderToChange } from '../services/openReminder.js';
import type { ReminderReopener } from '../services/ReminderReopener.js';
import type { UpdateReminderInput } from './interfaces/UpdateReminderInput.js';

export type UpdateReminderDependencies = {
  reminderRepository: ReminderRepository;
  reminderReopener: ReminderReopener;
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
  private readonly reminderReopener: ReminderReopener;
  private readonly gardenAccess: GardenAccess;
  private readonly unitOfWork: UnitOfWork;
  private readonly clock: () => Date;

  constructor({
    reminderRepository,
    reminderReopener,
    gardenAccess,
    unitOfWork,
    clock
  }: UpdateReminderDependencies) {
    this.reminderRepository = reminderRepository;
    this.reminderReopener = reminderReopener;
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
    const { status } = input;
    const isReopeningCropWork =
      !reminder.isPending() &&
      status === 'pending' &&
      reminder.target.plantInstanceIds !== undefined;
    if (!isReopeningCropWork) return this.revise(reminder, revision);

    const reopening = {
      ...revision,
      before: reminderDomainMapper.toPrimitives(reminder),
      changes: { ...revision.changes, status }
    };

    return this.unitOfWork.run(() => this.reminderReopener.reopen(reopening));
  }

  private async revise(
    reminder: Reminder,
    { changes, actor, at }: Revision
  ): Promise<Reminder> {
    const before = reminderDomainMapper.toPrimitives(reminder);

    reminder.revise(changes, actor, at);
    reminder.syncVersion(
      await this.reminderRepository.updateWithDiff(
        before,
        reminderDomainMapper.toPrimitives(reminder)
      )
    );

    return reminder;
  }
}
