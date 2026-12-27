import { ensureVersion } from '../../../../shared/application/utils/ensureVersion.js';
import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import type { Reminder } from '../../domain/entities/Reminder.js';
import type { ReminderRepository } from '../../domain/repositories/interfaces/ReminderRepository.js';
import { reminderDomainMapper } from '../../mappers/reminderDomainMapper.js';
import { reminderInputMapper } from '../../mappers/reminderInputMapper.js';
import { openReminder } from '../services/openReminder.js';
import type { UpdateReminderInput } from './interfaces/UpdateReminderInput.js';

export type UpdateReminderDependencies = {
  reminderRepository: ReminderRepository;
  gardenAccess: GardenAccess;
  clock: () => Date;
};

export class UpdateReminder {
  private readonly reminderRepository: ReminderRepository;
  private readonly gardenAccess: GardenAccess;
  private readonly clock: () => Date;

  constructor({
    reminderRepository,
    gardenAccess,
    clock
  }: UpdateReminderDependencies) {
    this.reminderRepository = reminderRepository;
    this.gardenAccess = gardenAccess;
    this.clock = clock;
  }

  async execute(
    input: UpdateReminderInput,
    actor: string,
    expectedVersions: readonly number[]
  ): Promise<Reminder> {
    const reminder = await openReminder(
      {
        reminderRepository: this.reminderRepository,
        gardenAccess: this.gardenAccess
      },
      input.id,
      input.userId
    );

    ensureVersion(reminder.version, expectedVersions, 'Reminder', input.id);

    const changes = reminderInputMapper.toChanges(input);
    const before = reminderDomainMapper.toPrimitives(reminder);

    reminder.revise(changes, actor, this.clock());

    reminder.syncVersion(
      await this.reminderRepository.updateWithDiff(
        before,
        reminderDomainMapper.toPrimitives(reminder)
      )
    );

    return reminder;
  }
}
