import { ensureFound } from '../../../../shared/application/utils/ensureFound.js';
import { ensureVersion } from '../../../../shared/application/utils/ensureVersion.js';
import { DomainStaleVersionException } from '../../../../shared/domain/errors/index.js';
import type { ReminderRepository } from '../../domain/repositories/interfaces/ReminderRepository.js';

export type DeleteReminderDependencies = {
  reminderRepository: ReminderRepository;
};

export class DeleteReminder {
  private readonly reminderRepository: ReminderRepository;

  constructor({ reminderRepository }: DeleteReminderDependencies) {
    this.reminderRepository = reminderRepository;
  }

  async execute(
    id: string,
    userId: string,
    expectedVersions: readonly number[]
  ): Promise<void> {
    const reminder = ensureFound(
      await this.reminderRepository.findOwnedById(id, userId),
      'Reminder',
      id
    );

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
