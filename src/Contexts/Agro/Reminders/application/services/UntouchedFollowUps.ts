import { DomainConcurrentModificationException } from '../../../../shared/domain/errors/index.js';
import type { Reminder } from '../../domain/entities/Reminder.js';
import type { ReminderRepository } from '../../domain/repositories/interfaces/ReminderRepository.js';

export type UntouchedFollowUpsDependencies = {
  reminderRepository: ReminderRepository;
};

export class UntouchedFollowUps {
  private readonly reminderRepository: ReminderRepository;

  constructor({ reminderRepository }: UntouchedFollowUpsDependencies) {
    this.reminderRepository = reminderRepository;
  }

  /** Call it inside a unit of work. Answers the ones that it deletes. */
  async deleteAfter(
    ownerId: string,
    reminderIds: readonly string[]
  ): Promise<Reminder[]> {
    const followUps = await this.reminderRepository.findPendingFollowUpsOf(
      ownerId,
      reminderIds
    );
    const untouched = followUps.filter((reminder) =>
      reminder.isUntouchedPlan()
    );

    for (const { id, version } of untouched) {
      const wasDeleted = await this.reminderRepository.delete(id, version); // NOSONAR: MongoDB client sessions cannot execute concurrent operations within a transaction
      if (!wasDeleted) throw new DomainConcurrentModificationException();
    }

    return untouched;
  }
}
