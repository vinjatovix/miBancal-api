import type { UnitOfWork } from '../../../../shared/application/interfaces/index.js';
import { ensureVersion } from '../../../../shared/application/utils/ensureVersion.js';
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
import type { RecordedCompletion } from '../services/RecordedCompletion.js';
import type { ReminderReopener } from '../services/ReminderReopener.js';
import type { UntouchedFollowUps } from '../services/UntouchedFollowUps.js';

export type UndoReminderCompletionInput = GardenAuthor & {
  readonly id: string;
};

export type UndoReminderCompletionDependencies = {
  reminderRepository: ReminderRepository;
  gardenAccess: GardenAccess;
  recordedCompletion: RecordedCompletion;
  untouchedFollowUps: UntouchedFollowUps;
  reminderReopener: ReminderReopener;
  unitOfWork: UnitOfWork;
  clock: () => Date;
};

type Undoing = {
  readonly before: ReminderPrimitives;
  readonly person: GardenAuthor;
  readonly at: Date;
};

export class UndoReminderCompletion {
  private readonly reminderRepository: ReminderRepository;
  private readonly gardenAccess: GardenAccess;
  private readonly recordedCompletion: RecordedCompletion;
  private readonly untouchedFollowUps: UntouchedFollowUps;
  private readonly reminderReopener: ReminderReopener;
  private readonly unitOfWork: UnitOfWork;
  private readonly clock: () => Date;

  constructor({
    reminderRepository,
    gardenAccess,
    recordedCompletion,
    untouchedFollowUps,
    reminderReopener,
    unitOfWork,
    clock
  }: UndoReminderCompletionDependencies) {
    this.reminderRepository = reminderRepository;
    this.gardenAccess = gardenAccess;
    this.recordedCompletion = recordedCompletion;
    this.untouchedFollowUps = untouchedFollowUps;
    this.reminderReopener = reminderReopener;
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(
    { id, userId, username }: UndoReminderCompletionInput,
    expectedVersions: readonly number[]
  ): Promise<Reminder> {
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
    reminder.assertRecordedWork();

    const undoing: Undoing = {
      before: reminderDomainMapper.toPrimitives(reminder),
      person,
      at: this.clock()
    };

    return this.unitOfWork.run(() => this.undo(undoing));
  }

  // The unit of work may run this again, so it starts from the stored reminder
  // and reads again, in its snapshot, what it deletes and who may do it.
  private async undo({ before, person, at }: Undoing): Promise<Reminder> {
    const reminder = reminderDomainMapper.fromPrimitives(before);
    await ensureChangeable(reminder, person.userId, this.gardenAccess);
    const entries = await this.recordedCompletion.entriesOf(reminder);
    await this.recordedCompletion.ensureDeletableBy(entries, person);

    await this.recordedCompletion.deleteAll(entries);
    await this.untouchedFollowUps.deleteAfter(reminder.userId, [reminder.id]);

    return this.reminderReopener.reopen({
      before,
      changes: { status: 'pending' },
      userId: person.userId,
      actor: person.username,
      at
    });
  }
}
