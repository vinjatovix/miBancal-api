import type { PaginatedResult } from '../../../../../shared/domain/query/interfaces/PaginatedResult.js';
import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import {
  type LocationPermission,
  permissionOver
} from '../../../LocationSharing/domain/entities/LocationAccess.js';
import type { Reminder } from '../../domain/entities/Reminder.js';
import type {
  ReminderListOptions,
  ReminderRepository
} from '../../domain/repositories/interfaces/ReminderRepository.js';

export type ListUserRemindersDependencies = {
  reminderRepository: ReminderRepository;
  gardenAccess: GardenAccess;
};

export type ListUserRemindersInput = ReminderListOptions & {
  /** Both kinds when absent. */
  permissions?: readonly LocationPermission[];
};

export type ListedReminder = {
  readonly reminder: Reminder;
  readonly permission: LocationPermission;
  /** Where the bed is now; absent when it is in no location. */
  readonly locationId?: string;
};

export class ListUserReminders {
  private readonly reminderRepository: ReminderRepository;
  private readonly gardenAccess: GardenAccess;

  constructor({
    reminderRepository,
    gardenAccess
  }: ListUserRemindersDependencies) {
    this.reminderRepository = reminderRepository;
    this.gardenAccess = gardenAccess;
  }

  async execute(
    userId: string,
    { permissions, ...options }: ListUserRemindersInput = {}
  ): Promise<PaginatedResult<ListedReminder>> {
    const reach = await this.gardenAccess.bedReachOf(userId, permissions);

    const { data, pagination } = await this.reminderRepository.listWithin(
      reach,
      { ...options, sort: options.sort ?? { scheduledDate: 'asc' } }
    );
    const locationOfBed = await this.locationsOf(data);

    return {
      data: data.map((reminder) => {
        const locationId = locationOfBed.get(reminder.target.bedId);

        return {
          reminder,
          permission: permissionOver(reminder.userId, userId),
          ...(locationId !== undefined && { locationId })
        };
      }),
      pagination
    };
  }

  private async locationsOf(
    reminders: readonly Reminder[]
  ): Promise<ReadonlyMap<string, string>> {
    if (reminders.length === 0) return new Map();

    return this.gardenAccess.locationsOfBeds([
      ...new Set(reminders.map(({ target }) => target.bedId))
    ]);
  }
}
