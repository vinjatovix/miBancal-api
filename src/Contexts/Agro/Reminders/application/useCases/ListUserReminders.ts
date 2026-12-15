import type { PaginatedResult } from '../../../../../shared/domain/query/interfaces/PaginatedResult.js';
import type { QueryOptions } from '../../../../../shared/domain/query/interfaces/QueryOptions.js';
import type { Reminder } from '../../domain/entities/Reminder.js';
import type { ReminderFilter } from '../../domain/entities/types/ReminderFilter.js';
import type { ReminderRepository } from '../../domain/repositories/interfaces/ReminderRepository.js';

export type ListUserRemindersDependencies = {
  reminderRepository: ReminderRepository;
};

export type ListUserRemindersOptions = Omit<
  QueryOptions<ReminderFilter>,
  'filter'
> & {
  filter?: Partial<ReminderFilter>;
};

export class ListUserReminders {
  private readonly reminderRepository: ReminderRepository;

  constructor({ reminderRepository }: ListUserRemindersDependencies) {
    this.reminderRepository = reminderRepository;
  }

  async execute(
    userId: string,
    options: ListUserRemindersOptions = {}
  ): Promise<PaginatedResult<Reminder>> {
    // Owner scoping is never client-settable: `userId` always wins over any
    // filter the request could otherwise carry.
    return this.reminderRepository.listOwned({
      ...options,
      filter: { ...options.filter, userId: { eq: userId } },
      sort: options.sort ?? { scheduledDate: 'asc' }
    });
  }
}
