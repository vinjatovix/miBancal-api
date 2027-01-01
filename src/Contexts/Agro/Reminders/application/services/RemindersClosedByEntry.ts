import type {
  EntryDeletion,
  EntryDeletionFollower
} from '../../../CultivationLogs/application/interfaces/EntryDeletionFollower.js';
import type { CultivationLogEntry } from '../../../CultivationLogs/domain/entities/CultivationLogEntry.js';
import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import type { Reminder } from '../../domain/entities/Reminder.js';
import type { ReminderRepository } from '../../domain/repositories/interfaces/ReminderRepository.js';
import { byAgendaOrder } from '../../domain/services/remindersCompletedBy.js';
import { reminderDomainMapper } from '../../mappers/reminderDomainMapper.js';
import { canChangeReminder } from './openReminder.js';
import type { ReminderReopener } from './ReminderReopener.js';
import type { UntouchedFollowUps } from './UntouchedFollowUps.js';

export type RemindersClosedByEntryDependencies = {
  reminderRepository: ReminderRepository;
  gardenAccess: GardenAccess;
  reminderReopener: ReminderReopener;
  untouchedFollowUps: UntouchedFollowUps;
};

export class RemindersClosedByEntry implements EntryDeletionFollower {
  private readonly reminderRepository: ReminderRepository;
  private readonly gardenAccess: GardenAccess;
  private readonly reminderReopener: ReminderReopener;
  private readonly untouchedFollowUps: UntouchedFollowUps;

  constructor({
    reminderRepository,
    gardenAccess,
    reminderReopener,
    untouchedFollowUps
  }: RemindersClosedByEntryDependencies) {
    this.reminderRepository = reminderRepository;
    this.gardenAccess = gardenAccess;
    this.reminderReopener = reminderReopener;
    this.untouchedFollowUps = untouchedFollowUps;
  }

  async reopenableBy(
    entry: CultivationLogEntry,
    userId: string
  ): Promise<Reminder[]> {
    const closed = await this.reminderRepository.findClosedByEntry(
      entry.userId,
      entry
    );
    const reopenable: Reminder[] = [];

    for (const reminder of closed) {
      const canChange = await canChangeReminder(
        reminder,
        userId,
        this.gardenAccess
      ); // NOSONAR: MongoDB client sessions cannot execute concurrent operations within a transaction
      if (canChange) reopenable.push(reminder);
    }

    return reopenable.sort(byAgendaOrder);
  }

  async follow({ entry, userId, actor, at }: EntryDeletion): Promise<void> {
    const reminders = await this.reopenableBy(entry, userId);

    await this.untouchedFollowUps.deleteAfter(
      entry.userId,
      reminders.map(({ id }) => id)
    );
    for (const reminder of reminders) {
      await this.reminderReopener.reopen({
        before: reminderDomainMapper.toPrimitives(reminder),
        changes: { status: 'pending' },
        userId,
        actor,
        at
      }); // NOSONAR: MongoDB client sessions cannot execute concurrent operations within a transaction
    }
  }
}
