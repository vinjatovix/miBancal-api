import type { UnitOfWork } from '../../../../shared/application/interfaces/index.js';
import { ensureVersion } from '../../../../shared/application/utils/ensureVersion.js';
import type { CultivationLogEntry } from '../../../CultivationLogs/domain/entities/CultivationLogEntry.js';
import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import type { GardenAuthor } from '../../../shared/domain/GardenAuthor.js';
import type { Reminder } from '../../domain/entities/Reminder.js';
import type { ReminderPrimitives } from '../../domain/entities/types/ReminderPrimitives.js';
import type { ReminderRepository } from '../../domain/repositories/interfaces/ReminderRepository.js';
import { reminderDomainMapper } from '../../mappers/reminderDomainMapper.js';
import {
  ensureChangeable,
  openReminderToChange
} from '../services/openReminder.js';
import type { PlannedWorkRecorder } from '../services/PlannedWorkRecorder.js';
import type { RecordedCompletion } from '../services/RecordedCompletion.js';
import type { UntouchedFollowUps } from '../services/UntouchedFollowUps.js';
import type { CompletedReminder } from './CompleteReminder.js';
import type { CompleteReminderInput } from './interfaces/CompleteReminderInput.js';

export type CorrectReminderCompletionInput = CompleteReminderInput &
  GardenAuthor;

export type CorrectReminderCompletionDependencies = {
  reminderRepository: ReminderRepository;
  gardenAccess: GardenAccess;
  recordedCompletion: RecordedCompletion;
  untouchedFollowUps: UntouchedFollowUps;
  plannedWorkRecorder: PlannedWorkRecorder;
  unitOfWork: UnitOfWork;
  clock: () => Date;
};

type Correction = {
  readonly before: ReminderPrimitives;
  readonly entries: readonly CultivationLogEntry[];
  readonly person: GardenAuthor;
  readonly at: Date;
};

const isOnAnotherDay = (
  previous: readonly CultivationLogEntry[],
  [corrected]: readonly CultivationLogEntry[]
): boolean =>
  corrected !== undefined &&
  previous.some(({ date }) => !date.equals(corrected.date));

export class CorrectReminderCompletion {
  private readonly reminderRepository: ReminderRepository;
  private readonly gardenAccess: GardenAccess;
  private readonly recordedCompletion: RecordedCompletion;
  private readonly untouchedFollowUps: UntouchedFollowUps;
  private readonly plannedWorkRecorder: PlannedWorkRecorder;
  private readonly unitOfWork: UnitOfWork;
  private readonly clock: () => Date;

  constructor({
    reminderRepository,
    gardenAccess,
    recordedCompletion,
    untouchedFollowUps,
    plannedWorkRecorder,
    unitOfWork,
    clock
  }: CorrectReminderCompletionDependencies) {
    this.reminderRepository = reminderRepository;
    this.gardenAccess = gardenAccess;
    this.recordedCompletion = recordedCompletion;
    this.untouchedFollowUps = untouchedFollowUps;
    this.plannedWorkRecorder = plannedWorkRecorder;
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(
    { username, ...input }: CorrectReminderCompletionInput,
    expectedVersions: readonly number[]
  ): Promise<CompletedReminder> {
    const { id, userId } = input;
    const person: GardenAuthor = { userId, username };
    const reminder = await openReminderToChange(
      {
        reminderRepository: this.reminderRepository,
        gardenAccess: this.gardenAccess
      },
      id,
      userId
    );
    await this.recordedCompletion.ensureDeletableBy(
      await this.recordedCompletion.entriesOf(reminder),
      person
    );
    ensureVersion(reminder.version, expectedVersions, 'Reminder', id);
    reminder.assertRecordedWorkOf(input.type);

    const at = this.clock();
    const correction: Correction = {
      before: reminderDomainMapper.toPrimitives(reminder),
      entries: await this.plannedWorkRecorder.compose({
        reminder,
        done: input,
        userId,
        actor: username,
        at
      }),
      person,
      at
    };

    return this.unitOfWork.run(() => this.replace(correction));
  }

  // The unit of work may run this again, so it starts from the stored reminder
  // and reads again, in its snapshot, what it deletes and who may do it.
  private async replace({
    before,
    entries,
    person,
    at
  }: Correction): Promise<CompletedReminder> {
    const reminder = reminderDomainMapper.fromPrimitives(before);
    await ensureChangeable(reminder, person.userId, this.gardenAccess);
    const previous = await this.recordedCompletion.entriesOf(reminder);
    await this.recordedCompletion.ensureDeletableBy(previous, person);

    await this.recordedCompletion.deleteAll(previous);
    reminder.correctWork(
      entries.map(({ id }) => id),
      person.username,
      at
    );
    reminder.syncVersion(
      await this.reminderRepository.updateWithDiff(
        before,
        reminderDomainMapper.toPrimitives(reminder)
      )
    );
    const deletedFollowUps = isOnAnotherDay(previous, entries)
      ? await this.untouchedFollowUps.deleteAfter(reminder.userId, [
          reminder.id
        ])
      : [];

    return {
      reminder,
      entries,
      nextReminders: await this.record(reminder, entries, deletedFollowUps)
    };
  }

  private async record(
    reminder: Reminder,
    entries: readonly CultivationLogEntry[],
    deletedFollowUps: readonly Reminder[]
  ): Promise<Reminder[]> {
    if (deletedFollowUps.length > 0) {
      return this.plannedWorkRecorder.record(
        reminder,
        entries,
        deletedFollowUps.map(({ target }) => target)
      );
    }

    await this.plannedWorkRecorder.recordWithoutPlanning(entries);

    return [];
  }
}
