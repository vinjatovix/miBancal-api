import type { CalendarDate } from '../../../../../shared/domain/value-objects/CalendarDate.js';
import { DomainConcurrentModificationException } from '../../../../shared/domain/errors/index.js';
import {
  EventAlreadyClaimedException,
  type ProcessedEventsRepository
} from '../../../../shared/domain/events/index.js';
import type { Reminder } from '../../domain/entities/Reminder.js';
import type {
  LoggedAction,
  LoggedEntry,
  WorkPlace
} from '../../domain/LoggedAction.js';

/** Name of the consumer, shared by its event claims and by these ones. */
export const WORK_LOGGED_REACTION = 'work-logged-reminder-update';

const ANY_ANOMALY = 'any';
const ANY_SPECIES = 'any';

export type LoggedWorkLedgerDependencies = {
  processedEventsRepository: ProcessedEventsRepository;
  clock: () => Date;
};

type EntryKey = Pick<LoggedEntry, 'id' | 'recordedAt'>;

const placesOf = ({
  scope,
  bedId,
  plantId,
  plantInstanceId
}: LoggedAction): WorkPlace[] => {
  if (scope === 'instance' && plantInstanceId !== undefined) {
    return [{ scope: 'instance', plantInstanceId }];
  }

  return plantId === undefined
    ? [{ scope: 'bed', bedId }]
    : [
        { scope: 'bed', bedId, plantId },
        { scope: 'anySpeciesOfBed', bedId }
      ];
};

const placeText = (place: WorkPlace): string => {
  switch (place.scope) {
    case 'instance':
      return `crop:${place.plantInstanceId}`;
    case 'anySpeciesOfBed':
      return `bed:${place.bedId}:${ANY_SPECIES}`;
    case 'bed':
      return place.plantId === undefined
        ? `bed:${place.bedId}`
        : `bed:${place.bedId}:${place.plantId}`;
  }
};

const dayKey = (
  type: string,
  day: CalendarDate,
  place: WorkPlace,
  anomaly: string
): string => `${type}@${day.toString()}@${placeText(place)}@${anomaly}`;

// `recordedAt` tells apart an entry recorded again with the id of a deleted one.
const entryKey = ({ id, recordedAt }: EntryKey): string =>
  `${id}@${recordedAt.toISOString()}`;

/**
 * Remembers the work the system reacted to. A gardener corrects an entry by
 * deleting it and writing it again, so the log alone cannot tell.
 */
export class LoggedWorkLedger {
  private readonly processedEventsRepository: ProcessedEventsRepository;

  private readonly clock: () => Date;

  constructor({
    processedEventsRepository,
    clock
  }: LoggedWorkLedgerDependencies) {
    this.processedEventsRepository = processedEventsRepository;
    this.clock = clock;
  }

  async noteDay(action: LoggedAction): Promise<void> {
    const { type, date, anomalySlug } = action;
    const anomalies = [
      ANY_ANOMALY,
      ...(anomalySlug === undefined ? [] : [anomalySlug])
    ];
    const keys = placesOf(action).flatMap((place) =>
      anomalies.map((anomaly) => dayKey(type, date, place, anomaly))
    );

    for (const key of keys) {
      await this.claimOnce(key); // NOSONAR: MongoDB client sessions cannot execute concurrent operations within a transaction
    }
  }

  async hasSameDayWorkFor(
    { type, anomalySlug = ANY_ANOMALY }: Reminder,
    places: readonly WorkPlace[],
    day: CalendarDate
  ): Promise<boolean> {
    for (const place of places) {
      const noted = await this.has(dayKey(type, day, place, anomalySlug)); // NOSONAR: MongoDB client sessions cannot execute concurrent operations within a transaction
      if (noted) return true;
    }

    return false;
  }

  async note(entry: EntryKey): Promise<void> {
    await this.claimOnce(entryKey(entry));
  }

  async hasReactedTo(entry: EntryKey): Promise<boolean> {
    return (
      (await this.has(entryKey(entry))) || (await this.mayHaveForgotten(entry))
    );
  }

  private async mayHaveForgotten({ recordedAt }: EntryKey): Promise<boolean> {
    const ttlSeconds = await this.processedEventsRepository.claimTtlSeconds();
    if (ttlSeconds === undefined) return false;

    const ageMs = this.clock().getTime() - recordedAt.getTime();

    return ageMs > ttlSeconds * 1000;
  }

  private has(key: string): Promise<boolean> {
    return this.processedEventsRepository.has(WORK_LOGGED_REACTION, key);
  }

  // A duplicate claim aborts the transaction, so it is asked for first. One
  // lost to another reaction must retry the event: the base consumer would
  // take it for a duplicate and drop it.
  private async claimOnce(key: string): Promise<void> {
    if (await this.has(key)) return;

    try {
      await this.processedEventsRepository.claim(WORK_LOGGED_REACTION, key);
    } catch (error: unknown) {
      if (error instanceof EventAlreadyClaimedException) {
        throw new DomainConcurrentModificationException();
      }
      throw error;
    }
  }
}
