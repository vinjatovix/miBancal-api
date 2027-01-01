import { CalendarDate } from '../../../../../shared/domain/value-objects/CalendarDate.js';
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
import { LaterWorkRule } from '../../domain/services/followUpDay.js';
import type { ReminderTarget } from '../../domain/value-objects/ReminderTarget.js';
import type { WorkDone } from '../useCases/interfaces/CompleteReminderInput.js';
import type { LoggedWorkReader } from './LoggedWorkReader.js';
import type {
  LoggedWorkSettlement,
  WateringContext
} from './LoggedWorkSettlement.js';
import { harvestField, workOfReminder } from './workOfReminder.js';

export type PlannedWorkRecorderDependencies = {
  cultivationLogEntryRepository: CultivationLogEntryRepository;
  gardenAccess: GardenAccess;
  logEntryComposer: LogEntryComposer;
  loggedWorkReader: LoggedWorkReader;
  loggedWorkSettlement: LoggedWorkSettlement;
};

export type PlannedWork = {
  readonly reminder: Reminder;
  readonly done: WorkDone;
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

export class PlannedWorkRecorder {
  private readonly cultivationLogEntryRepository: CultivationLogEntryRepository;
  private readonly gardenAccess: GardenAccess;
  private readonly logEntryComposer: LogEntryComposer;
  private readonly loggedWorkReader: LoggedWorkReader;
  private readonly loggedWorkSettlement: LoggedWorkSettlement;

  constructor({
    cultivationLogEntryRepository,
    gardenAccess,
    logEntryComposer,
    loggedWorkReader,
    loggedWorkSettlement
  }: PlannedWorkRecorderDependencies) {
    this.cultivationLogEntryRepository = cultivationLogEntryRepository;
    this.gardenAccess = gardenAccess;
    this.logEntryComposer = logEntryComposer;
    this.loggedWorkReader = loggedWorkReader;
    this.loggedWorkSettlement = loggedWorkSettlement;
  }

  /** Writes nothing, so a refusal leaves everything as it was. */
  async compose({
    reminder,
    done,
    userId,
    actor,
    at
  }: PlannedWork): Promise<CultivationLogEntry[]> {
    const works = workOfReminder(
      reminder,
      done,
      await this.workedCrops(reminder, done.date, userId)
    );
    const entries: CultivationLogEntry[] = [];

    // One after another, so the first refusal is always the one reported.
    for (const [index, work] of works.entries()) {
      const composed = await this.composed(
        { ...work, userId, recordedBy: actor },
        reminder,
        at
      ).catch((error: unknown) => {
        throw done.type === 'harvest' ? namingTheSpecies(error, index) : error;
      });
      entries.push(CultivationLogEntry.recordPlanned(composed));
    }

    return entries;
  }

  /**
   * Call it inside a unit of work, once the reminder is completed. Answers the
   * reminders that the entries plan, which are only for the targets to plan.
   */
  async record(
    reminder: Reminder,
    entries: readonly CultivationLogEntry[],
    targetsToPlan: readonly ReminderTarget[] = [reminder.target]
  ): Promise<Reminder[]> {
    await this.cultivationLogEntryRepository.createMany(entries);

    const nextReminders: Reminder[] = [];
    for (const entry of entries) {
      const planned = await this.loggedWorkSettlement.settle({
        entry,
        ownerId: reminder.userId,
        laterWorkRule: LaterWorkRule.COUNTS_FROM_LATEST,
        wateringContext: () =>
          this.wateringContext(reminder, entry, targetsToPlan)
      }); // NOSONAR: MongoDB client sessions cannot execute concurrent operations within a transaction
      nextReminders.push(...planned);
    }

    return nextReminders;
  }

  /** As `record`, but the agenda stays as it is. */
  async recordWithoutPlanning(
    entries: readonly CultivationLogEntry[]
  ): Promise<void> {
    await this.cultivationLogEntryRepository.createMany(entries);

    for (const entry of entries) {
      await this.loggedWorkSettlement.note(entry); // NOSONAR: MongoDB client sessions cannot execute concurrent operations within a transaction
    }
  }

  private async workedCrops(
    { target }: Reminder,
    date: string,
    userId: string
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

  private async wateringContext(
    reminder: Reminder,
    entry: CultivationLogEntry,
    targetsToPlan: readonly ReminderTarget[]
  ): Promise<WateringContext> {
    const work = await this.loggedWorkReader.read(entry, reminder.userId);
    const laterWork = await this.cultivationLogEntryRepository.findLaterThan(
      reminder.userId,
      entry.type,
      entry.date
    );

    return {
      work,
      groups: targetsToPlan.map((target) => ({
        target,
        completed: [reminder]
      })),
      laterWork
    };
  }
}
