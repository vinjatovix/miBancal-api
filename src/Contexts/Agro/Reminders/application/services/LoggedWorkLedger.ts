import type { CalendarDate } from '../../../../../shared/domain/value-objects/CalendarDate.js';
import { DomainConcurrentModificationException } from '../../../../shared/domain/errors/index.js';
import {
  EventAlreadyClaimedException,
  type ProcessedEventsRepository
} from '../../../../shared/domain/events/index.js';
import type { PlantInstanceId } from '../../../PlantInstances/domain/PlantInstanceId.js';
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

type SinglePlace = Exclude<WorkPlace, { scope: 'crops' }>;

type WorkOfDay = { type: string; day: CalendarDate; anomaly: string };

const placesOf = ({
  bedId,
  plantId,
  namedCropIds
}: LoggedAction): SinglePlace[] => {
  if (namedCropIds !== undefined) {
    return namedCropIds.map((plantInstanceId) => ({
      scope: 'instance',
      plantInstanceId
    }));
  }

  return plantId === undefined
    ? [{ scope: 'bed', bedId }]
    : [
        { scope: 'bed', bedId, plantId },
        { scope: 'anySpeciesOfBed', bedId }
      ];
};

const placeText = (place: SinglePlace): string => {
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

const dayKey = ({ type, day, anomaly }: WorkOfDay, place: string): string =>
  `${type}@${day.toString()}@${place}@${anomaly}`;

// The key of an entry follows, so that entries of one crop each never count
// together as work on all of them.
const setKeyStart = (work: WorkOfDay, cropId: PlantInstanceId): string =>
  dayKey(work, `crops:${cropId}`) + '@';

// `recordedAt` tells apart an entry recorded again with the id of a deleted one.
const entryKey = ({ id, recordedAt }: EntryKey): string =>
  `${id}@${recordedAt.toISOString()}`;

const worksOf = ({ type, date, anomalySlug }: LoggedAction): WorkOfDay[] =>
  [ANY_ANOMALY, ...(anomalySlug === undefined ? [] : [anomalySlug])].map(
    (anomaly) => ({ type, day: date, anomaly })
  );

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

  async noteDay(entry: LoggedEntry): Promise<void> {
    const { namedCropIds = [] } = entry;
    const works = worksOf(entry);

    if (namedCropIds.length > 1) {
      return this.claimAllOnce(
        works.flatMap((work) =>
          namedCropIds.map((id) => setKeyStart(work, id) + entryKey(entry))
        )
      );
    }

    const keys = placesOf(entry).flatMap((place) =>
      works.map((work) => dayKey(work, placeText(place)))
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
    const work = { type, day, anomaly: anomalySlug };

    for (const place of places) {
      const noted = await (place.scope === 'crops'
        ? this.hasOneEntryOnAll(work, place.plantInstanceIds)
        : this.has(dayKey(work, placeText(place)))); // NOSONAR: MongoDB client sessions cannot execute concurrent operations within a transaction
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

  private async hasOneEntryOnAll(
    work: WorkOfDay,
    [first, ...others]: readonly PlantInstanceId[]
  ): Promise<boolean> {
    if (first === undefined) return false;
    const start = setKeyStart(work, first);
    const claimed = await this.processedEventsRepository.findClaimed(
      WORK_LOGGED_REACTION,
      start
    );

    for (const key of claimed) {
      const entry = key.slice(start.length);
      const hasAll = await this.processedEventsRepository.hasAll(
        WORK_LOGGED_REACTION,
        others.map((id) => setKeyStart(work, id) + entry)
      ); // NOSONAR: MongoDB client sessions cannot execute concurrent operations within a transaction
      if (hasAll) return true;
    }

    return false;
  }

  private has(key: string): Promise<boolean> {
    return this.processedEventsRepository.has(WORK_LOGGED_REACTION, key);
  }

  private async claimOnce(key: string): Promise<void> {
    if (await this.has(key)) return;

    await this.retryingWhenLost(
      this.processedEventsRepository.claim(WORK_LOGGED_REACTION, key)
    );
  }

  private async claimAllOnce(keys: readonly string[]): Promise<void> {
    const isNoted = await this.processedEventsRepository.hasAll(
      WORK_LOGGED_REACTION,
      keys
    );
    if (isNoted) return;

    await this.retryingWhenLost(
      this.processedEventsRepository.claimAll(WORK_LOGGED_REACTION, keys)
    );
  }

  // A duplicate claim aborts the transaction, so it is asked for first. One
  // lost to another reaction must retry the event: the base consumer would
  // take it for a duplicate and drop it.
  private async retryingWhenLost(claiming: Promise<void>): Promise<void> {
    try {
      await claiming;
    } catch (error: unknown) {
      if (error instanceof EventAlreadyClaimedException) {
        throw new DomainConcurrentModificationException();
      }
      throw error;
    }
  }
}
