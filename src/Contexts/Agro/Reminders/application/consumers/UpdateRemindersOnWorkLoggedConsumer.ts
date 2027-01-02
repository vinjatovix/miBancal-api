import {
  type AppliedLogContext,
  IdempotentDomainEventConsumer,
  type KafkaDomainEventEnvelope,
  parseEventPayload
} from '../../../../shared/application/consumers/index.js';
import type { UnitOfWork } from '../../../../shared/application/interfaces/index.js';
import type { ProcessedEventsRepository } from '../../../../shared/domain/events/index.js';
import type { AppLogger } from '../../../../shared/plugins/index.js';
import { cultivationLogEntryRecordedPayloadSchema } from '../../../CultivationLogs/application/events/index.js';
import type { CultivationLogEntry } from '../../../CultivationLogs/domain/entities/CultivationLogEntry.js';
import { CultivationLogEntryRecorded } from '../../../CultivationLogs/domain/events/index.js';
import type { CultivationLogEntryRepository } from '../../../CultivationLogs/domain/repositories/interfaces/CultivationLogEntryRepository.js';
import type { Reminder } from '../../domain/entities/Reminder.js';
import type { LoggedAction } from '../../domain/LoggedAction.js';
import type { ReminderRepository } from '../../domain/repositories/interfaces/ReminderRepository.js';
import { LaterWorkRule } from '../../domain/services/followUpDay.js';
import {
  isWithinEarlyCompletion,
  remindersCompletedBy
} from '../../domain/services/remindersCompletedBy.js';
import {
  type LoggedWorkLedger,
  WORK_LOGGED_REACTION
} from '../services/LoggedWorkLedger.js';
import type {
  LoggedWork,
  LoggedWorkReader
} from '../services/LoggedWorkReader.js';
import type { LoggedWorkSettlement } from '../services/LoggedWorkSettlement.js';
import { completeAllBySystem } from './completeAllBySystem.js';
import { dismissAllBySystem } from './dismissAllBySystem.js';

export type UpdateRemindersOnWorkLoggedConsumerDependencies = {
  processedEventsRepository: ProcessedEventsRepository;
  cultivationLogEntryRepository: CultivationLogEntryRepository;
  reminderRepository: ReminderRepository;
  loggedWorkReader: LoggedWorkReader;
  loggedWorkLedger: LoggedWorkLedger;
  loggedWorkSettlement: LoggedWorkSettlement;
  unitOfWork: UnitOfWork;
  logger: AppLogger;
  clock: () => Date;
};

type RecordedEntry = {
  entryId: string;
  ownerId: string;
  recordedAt: Date;
};

export class UpdateRemindersOnWorkLoggedConsumer extends IdempotentDomainEventConsumer<RecordedEntry> {
  public readonly name = WORK_LOGGED_REACTION;
  public readonly eventNames: ReadonlySet<string> = new Set([
    CultivationLogEntryRecorded.EVENT_NAME
  ]);

  private readonly cultivationLogEntryRepository: CultivationLogEntryRepository;
  private readonly reminderRepository: ReminderRepository;
  private readonly loggedWorkReader: LoggedWorkReader;
  private readonly loggedWorkLedger: LoggedWorkLedger;
  private readonly loggedWorkSettlement: LoggedWorkSettlement;
  private readonly clock: () => Date;

  constructor({
    processedEventsRepository,
    cultivationLogEntryRepository,
    reminderRepository,
    loggedWorkReader,
    loggedWorkLedger,
    loggedWorkSettlement,
    unitOfWork,
    logger,
    clock
  }: UpdateRemindersOnWorkLoggedConsumerDependencies) {
    super({ processedEventsRepository, unitOfWork, logger });
    this.cultivationLogEntryRepository = cultivationLogEntryRepository;
    this.reminderRepository = reminderRepository;
    this.loggedWorkReader = loggedWorkReader;
    this.loggedWorkLedger = loggedWorkLedger;
    this.loggedWorkSettlement = loggedWorkSettlement;
    this.clock = clock;
  }

  protected interpret(envelope: KafkaDomainEventEnvelope): RecordedEntry {
    const { ownerId } = parseEventPayload(
      cultivationLogEntryRecordedPayloadSchema,
      envelope
    );

    return {
      entryId: envelope.aggregateId,
      ownerId,
      recordedAt: new Date(envelope.occurredAt)
    };
  }

  protected async apply(recorded: RecordedEntry): Promise<AppliedLogContext> {
    const entry = await this.announcedEntry(recorded);
    if (entry === undefined) return { skipped: 'entryDeleted' };

    const work = await this.loggedWorkReader.read(entry, recorded.ownerId);

    return entry.type === 'recovery'
      ? this.dismissTreatments(entry, work)
      : this.reactToWork(entry, work);
  }

  // An id can be recorded again after a deletion: each announcement acts only
  // on its own entry.
  private async announcedEntry({
    entryId,
    ownerId,
    recordedAt
  }: RecordedEntry): Promise<CultivationLogEntry | undefined> {
    const entry = await this.cultivationLogEntryRepository.findOwnedById(
      entryId,
      ownerId
    );

    return entry?.recordedAt.getTime() === recordedAt.getTime()
      ? entry
      : undefined;
  }

  private async dismissTreatments(
    entry: CultivationLogEntry,
    { covered }: LoggedWork
  ): Promise<AppliedLogContext> {
    const dismissedReminders = await dismissAllBySystem(
      covered,
      'anomalyRecovered',
      this.clock(),
      this.reminderRepository,
      entry
    );

    return { dismissedReminders };
  }

  private async reactToWork(
    entry: CultivationLogEntry,
    work: LoggedWork
  ): Promise<AppliedLogContext> {
    const laterWork = await this.laterWork(entry, work);
    const served = await this.alreadyServed(entry, work, laterWork);
    const groups = remindersCompletedBy(entry.date, work.covered, ({ id }) =>
      served.has(id)
    );
    const completedReminders = await completeAllBySystem(
      groups.flatMap(({ completed }) => completed),
      this.clock(),
      this.reminderRepository,
      entry
    );
    const planned = await this.loggedWorkSettlement.settle({
      entry,
      ownerId: entry.userId,
      laterWorkRule: LaterWorkRule.STOPS_ONCE_REACTED,
      wateringContext: () => Promise.resolve({ work, groups, laterWork })
    });

    return entry.type === 'watering'
      ? { completedReminders, plannedReminders: planned.length }
      : { completedReminders };
  }

  private async laterWork(
    { userId, type, date }: CultivationLogEntry,
    { covered }: LoggedWork
  ): Promise<CultivationLogEntry[]> {
    if (covered.length === 0) return [];

    return this.cultivationLogEntryRepository.findLaterThan(userId, type, date);
  }

  private async alreadyServed(
    entry: CultivationLogEntry,
    { covered, coverage }: LoggedWork,
    laterWork: readonly LoggedAction[]
  ): Promise<ReadonlySet<string>> {
    const { date } = entry;
    const served = new Set<string>();
    const servedByLaterWork = (reminder: Reminder): boolean =>
      laterWork.some(
        (later) =>
          reminder.isFulfilledBy(later) &&
          coverage.covers(later, reminder.target)
      );

    for (const reminder of covered) {
      if (!isWithinEarlyCompletion(reminder, date)) continue;

      const isServed =
        servedByLaterWork(reminder) ||
        (await this.loggedWorkLedger.hasSameDayWorkFor(
          reminder,
          coverage.placesCovering(reminder.target, entry),
          date
        )); // NOSONAR: MongoDB client sessions cannot execute concurrent operations within a transaction
      if (isServed) served.add(reminder.id);
    }

    return served;
  }
}
