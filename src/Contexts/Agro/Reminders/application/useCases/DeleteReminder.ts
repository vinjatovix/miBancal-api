import { ensureVersion } from '../../../../shared/application/utils/ensureVersion.js';
import {
  DomainForbiddenException,
  DomainStaleVersionException
} from '../../../../shared/domain/errors/index.js';
import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import type { ReminderRepository } from '../../domain/repositories/interfaces/ReminderRepository.js';
import { openReminderToChange } from '../services/openReminder.js';
import type { DeleteReminderInput } from './interfaces/DeleteReminderInput.js';

export type DeleteReminderDependencies = {
  reminderRepository: ReminderRepository;
  gardenAccess: GardenAccess;
};

export class DeleteReminder {
  private readonly reminderRepository: ReminderRepository;
  private readonly gardenAccess: GardenAccess;

  constructor({
    reminderRepository,
    gardenAccess
  }: DeleteReminderDependencies) {
    this.reminderRepository = reminderRepository;
    this.gardenAccess = gardenAccess;
  }

  async execute(
    { id, userId, username }: DeleteReminderInput,
    expectedVersions: readonly number[]
  ): Promise<void> {
    const reminder = await openReminderToChange(
      {
        reminderRepository: this.reminderRepository,
        gardenAccess: this.gardenAccess
      },
      id,
      userId
    );

    if (reminder.userId !== userId && !reminder.createdByPerson(username)) {
      throw new DomainForbiddenException('You cannot delete this reminder');
    }

    ensureVersion(reminder.version, expectedVersions, 'Reminder', id);

    const wasDeleted = await this.reminderRepository.delete(
      id,
      reminder.version
    );

    if (!wasDeleted) {
      throw new DomainStaleVersionException(`Reminder version mismatch: ${id}`);
    }
  }
}
