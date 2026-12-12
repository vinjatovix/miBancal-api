import { ensureFound } from '../../../../shared/application/utils/ensureFound.js';
import type { Reminder } from '../../domain/entities/Reminder.js';
import type { ReminderRepository } from '../../domain/repositories/interfaces/ReminderRepository.js';

export type GetReminderByIdDependencies = {
  reminderRepository: ReminderRepository;
};

export class GetReminderById {
  private readonly reminderRepository: ReminderRepository;

  constructor({ reminderRepository }: GetReminderByIdDependencies) {
    this.reminderRepository = reminderRepository;
  }

  async execute(id: string, userId: string): Promise<Reminder> {
    return ensureFound(
      await this.reminderRepository.findOwnedById(id, userId),
      'Reminder',
      id
    );
  }
}
