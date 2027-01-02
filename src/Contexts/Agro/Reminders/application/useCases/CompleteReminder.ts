import type { UnitOfWork } from '../../../../shared/application/interfaces/index.js';
import { ensureVersion } from '../../../../shared/application/utils/ensureVersion.js';
import type { CultivationLogEntry } from '../../../CultivationLogs/domain/entities/CultivationLogEntry.js';
import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import type { Reminder } from '../../domain/entities/Reminder.js';
import type { ReminderPrimitives } from '../../domain/entities/types/ReminderPrimitives.js';
import type { ReminderRepository } from '../../domain/repositories/interfaces/ReminderRepository.js';
import { reminderDomainMapper } from '../../mappers/reminderDomainMapper.js';
import {
  ensureChangeable,
  openReminderToChange
} from '../services/openReminder.js';
import type { PlannedWorkRecorder } from '../services/PlannedWorkRecorder.js';
import type { CompleteReminderInput } from './interfaces/CompleteReminderInput.js';

export type CompleteReminderDependencies = {
  reminderRepository: ReminderRepository;
  gardenAccess: GardenAccess;
  plannedWorkRecorder: PlannedWorkRecorder;
  unitOfWork: UnitOfWork;
  clock: () => Date;
};

export type CompletedReminder = {
  reminder: Reminder;
  entries: readonly CultivationLogEntry[];
  nextReminders: readonly Reminder[];
};

type Completion = {
  readonly before: ReminderPrimitives;
  readonly entries: readonly CultivationLogEntry[];
  readonly userId: string;
  readonly actor: string;
  readonly at: Date;
};

export class CompleteReminder {
  private readonly reminderRepository: ReminderRepository;
  private readonly gardenAccess: GardenAccess;
  private readonly plannedWorkRecorder: PlannedWorkRecorder;
  private readonly unitOfWork: UnitOfWork;
  private readonly clock: () => Date;

  constructor({
    reminderRepository,
    gardenAccess,
    plannedWorkRecorder,
    unitOfWork,
    clock
  }: CompleteReminderDependencies) {
    this.reminderRepository = reminderRepository;
    this.gardenAccess = gardenAccess;
    this.plannedWorkRecorder = plannedWorkRecorder;
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(
    input: CompleteReminderInput,
    actor: string,
    expectedVersions: readonly number[]
  ): Promise<CompletedReminder> {
    const reminder = await openReminderToChange(
      {
        reminderRepository: this.reminderRepository,
        gardenAccess: this.gardenAccess
      },
      input.id,
      input.userId
    );
    ensureVersion(reminder.version, expectedVersions, 'Reminder', input.id);
    reminder.assertAwaitsWork(input.type);

    const at = this.clock();
    const completion: Completion = {
      before: reminderDomainMapper.toPrimitives(reminder),
      entries: await this.plannedWorkRecorder.compose({
        reminder,
        done: input,
        userId: input.userId,
        actor,
        at
      }),
      userId: input.userId,
      actor,
      at
    };

    return this.unitOfWork.run(() => this.store(completion));
  }

  // The unit of work may run this again, so it starts from the stored reminder.
  private async store({
    before,
    entries,
    userId,
    actor,
    at
  }: Completion): Promise<CompletedReminder> {
    const reminder = reminderDomainMapper.fromPrimitives(before);
    // Again, in the snapshot that plans the next watering: a crop that left
    // meanwhile must not take it to a bed that the editor cannot open.
    await ensureChangeable(reminder, userId, this.gardenAccess);
    reminder.completeWithWork(
      entries.map(({ id }) => id),
      actor,
      at
    );
    reminder.syncVersion(
      await this.reminderRepository.updateWithDiff(
        before,
        reminderDomainMapper.toPrimitives(reminder)
      )
    );

    return {
      reminder,
      entries,
      nextReminders: await this.plannedWorkRecorder.record(reminder, entries)
    };
  }
}
