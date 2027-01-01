import { CalendarDate } from '../../../../../shared/domain/value-objects/CalendarDate.js';
import type { UnitOfWork } from '../../../../shared/application/interfaces/index.js';
import { ensureVersion } from '../../../../shared/application/utils/ensureVersion.js';
import { InvalidArgumentException } from '../../../../shared/domain/errors/index.js';
import type { LogEntryComposer } from '../../../CultivationLogs/application/services/LogEntryComposer.js';
import { randomCultivationLogEntryId } from '../../../CultivationLogs/domain/CultivationLogEntryId.js';
import {
  CultivationLogEntry,
  type RecordedWork
} from '../../../CultivationLogs/domain/entities/CultivationLogEntry.js';
import type { CultivationLogEntryRepository } from '../../../CultivationLogs/domain/repositories/interfaces/CultivationLogEntryRepository.js';
import type { ReportedWorkInput } from '../../../CultivationLogs/domain/value-objects/ReportedWork.js';
import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import type { PlantInstance } from '../../../PlantInstances/domain/entities/PlantInstance.js';
import type { Reminder } from '../../domain/entities/Reminder.js';
import type { ReminderPrimitives } from '../../domain/entities/types/ReminderPrimitives.js';
import type { ReminderRepository } from '../../domain/repositories/interfaces/ReminderRepository.js';
import { LaterWorkRule } from '../../domain/services/followUpDay.js';
import { reminderDomainMapper } from '../../mappers/reminderDomainMapper.js';
import type { LoggedWorkReader } from '../services/LoggedWorkReader.js';
import type {
  LoggedWorkSettlement,
  WateringContext
} from '../services/LoggedWorkSettlement.js';
import {
  ensureChangeable,
  openReminderToChange
} from '../services/openReminder.js';
import { harvestField, workOfReminder } from '../services/workOfReminder.js';
import type { CompleteReminderInput } from './interfaces/CompleteReminderInput.js';

export type CompleteReminderDependencies = {
  reminderRepository: ReminderRepository;
  cultivationLogEntryRepository: CultivationLogEntryRepository;
  gardenAccess: GardenAccess;
  logEntryComposer: LogEntryComposer;
  loggedWorkReader: LoggedWorkReader;
  loggedWorkSettlement: LoggedWorkSettlement;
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

const namingTheSpecies = (error: unknown, index: number): unknown => {
  if (!(error instanceof InvalidArgumentException) || !error.errors) {
    return error;
  }

  const fields: Readonly<Record<string, string>> = {
    plantId: harvestField(index, 'plantId'),
    'details.yieldGrams': harvestField(index, 'yieldGrams')
  };

  return new InvalidArgumentException(
    error.message,
    Object.fromEntries(
      Object.entries(error.errors).map(([field, rule]) => [
        fields[field] ?? field,
        rule
      ])
    )
  );
};

export class CompleteReminder {
  private readonly reminderRepository: ReminderRepository;
  private readonly cultivationLogEntryRepository: CultivationLogEntryRepository;
  private readonly gardenAccess: GardenAccess;
  private readonly logEntryComposer: LogEntryComposer;
  private readonly loggedWorkReader: LoggedWorkReader;
  private readonly loggedWorkSettlement: LoggedWorkSettlement;
  private readonly unitOfWork: UnitOfWork;
  private readonly clock: () => Date;

  constructor({
    reminderRepository,
    cultivationLogEntryRepository,
    gardenAccess,
    logEntryComposer,
    loggedWorkReader,
    loggedWorkSettlement,
    unitOfWork,
    clock
  }: CompleteReminderDependencies) {
    this.reminderRepository = reminderRepository;
    this.cultivationLogEntryRepository = cultivationLogEntryRepository;
    this.gardenAccess = gardenAccess;
    this.logEntryComposer = logEntryComposer;
    this.loggedWorkReader = loggedWorkReader;
    this.loggedWorkSettlement = loggedWorkSettlement;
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
      entries: await this.entriesOf(reminder, input, actor, at),
      userId: input.userId,
      actor,
      at
    };

    return this.unitOfWork.run(() => this.store(completion));
  }

  private async entriesOf(
    reminder: Reminder,
    input: CompleteReminderInput,
    actor: string,
    at: Date
  ): Promise<CultivationLogEntry[]> {
    const works = workOfReminder(
      reminder,
      input,
      await this.workedCrops(reminder, input)
    );
    const entries: CultivationLogEntry[] = [];

    // One after another, so the first refusal is always the one reported.
    for (const [index, work] of works.entries()) {
      const composed = await this.composed(
        { ...work, userId: input.userId, recordedBy: actor },
        reminder,
        at
      ).catch((error: unknown) => {
        throw input.type === 'harvest' ? namingTheSpecies(error, index) : error;
      });
      entries.push(CultivationLogEntry.recordPlanned(composed));
    }

    return entries;
  }

  private async workedCrops(
    { target }: Reminder,
    { date, userId }: CompleteReminderInput
  ): Promise<PlantInstance[]> {
    const { plantInstanceIds } = target;

    return plantInstanceIds === undefined
      ? []
      : this.gardenAccess.openWorkedCrops(
          plantInstanceIds,
          CalendarDate.parse(date, 'date'),
          userId
        );
  }

  private composed(
    work: ReportedWorkInput & { userId: string; recordedBy: string },
    { anomalySlug }: Reminder,
    at: Date
  ): Promise<RecordedWork> {
    return this.logEntryComposer.compose(
      { ...work, id: randomCultivationLogEntryId() },
      at,
      { plannedAnomalySlug: anomalySlug }
    );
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
    await this.cultivationLogEntryRepository.createMany(entries);

    const nextReminders: Reminder[] = [];
    for (const entry of entries) {
      const planned = await this.loggedWorkSettlement.settle({
        entry,
        ownerId: reminder.userId,
        laterWorkRule: LaterWorkRule.COUNTS_FROM_LATEST,
        wateringContext: () => this.wateringContext(reminder, entry)
      }); // NOSONAR: MongoDB client sessions cannot execute concurrent operations within a transaction
      nextReminders.push(...planned);
    }

    return { reminder, entries, nextReminders };
  }

  private async wateringContext(
    reminder: Reminder,
    entry: CultivationLogEntry
  ): Promise<WateringContext> {
    const work = await this.loggedWorkReader.read(entry, reminder.userId);
    const laterWork = await this.cultivationLogEntryRepository.findLaterThan(
      reminder.userId,
      entry.type,
      entry.date
    );

    return {
      work,
      groups: [{ target: reminder.target, completed: [reminder] }],
      laterWork
    };
  }
}
