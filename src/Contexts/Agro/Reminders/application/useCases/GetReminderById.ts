import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import type { Reminder } from '../../domain/entities/Reminder.js';
import type { ReminderRepository } from '../../domain/repositories/interfaces/ReminderRepository.js';
import { openReminder } from '../services/openReminder.js';

export type GetReminderByIdDependencies = {
  reminderRepository: ReminderRepository;
  gardenAccess: GardenAccess;
};

export class GetReminderById {
  private readonly reminderRepository: ReminderRepository;
  private readonly gardenAccess: GardenAccess;

  constructor({
    reminderRepository,
    gardenAccess
  }: GetReminderByIdDependencies) {
    this.reminderRepository = reminderRepository;
    this.gardenAccess = gardenAccess;
  }

  async execute(id: string, userId: string): Promise<Reminder> {
    return openReminder(
      {
        reminderRepository: this.reminderRepository,
        gardenAccess: this.gardenAccess
      },
      id,
      userId
    );
  }
}
