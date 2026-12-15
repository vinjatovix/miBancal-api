import { ensureFound } from '../../../../shared/application/utils/ensureFound.js';
import { ensureVersion } from '../../../../shared/application/utils/ensureVersion.js';
import type { Reminder } from '../../domain/entities/Reminder.js';
import type { ReminderRepository } from '../../domain/repositories/interfaces/ReminderRepository.js';
import { reminderDomainMapper } from '../../mappers/reminderDomainMapper.js';
import { reminderInputMapper } from '../../mappers/reminderInputMapper.js';
import type { UpdateReminderInput } from './interfaces/UpdateReminderInput.js';

export type UpdateReminderDependencies = {
  reminderRepository: ReminderRepository;
  clock: () => Date;
};

export class UpdateReminder {
  private readonly reminderRepository: ReminderRepository;
  private readonly clock: () => Date;

  constructor({ reminderRepository, clock }: UpdateReminderDependencies) {
    this.reminderRepository = reminderRepository;
    this.clock = clock;
  }

  async execute(
    input: UpdateReminderInput,
    actor: string,
    expectedVersions: readonly number[]
  ): Promise<Reminder> {
    const reminder = ensureFound(
      await this.reminderRepository.findOwnedById(input.id, input.userId),
      'Reminder',
      input.id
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
