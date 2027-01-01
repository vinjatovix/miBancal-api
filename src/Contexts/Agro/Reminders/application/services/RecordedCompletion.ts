import { DomainForbiddenException } from '../../../../shared/domain/errors/index.js';
import { deletionAccessOf } from '../../../CultivationLogs/application/services/deletionAccess.js';
import type { CultivationLogEntry } from '../../../CultivationLogs/domain/entities/CultivationLogEntry.js';
import type { CultivationLogEntryRepository } from '../../../CultivationLogs/domain/repositories/interfaces/CultivationLogEntryRepository.js';
import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import type { GardenAuthor } from '../../../shared/domain/GardenAuthor.js';
import type { Reminder } from '../../domain/entities/Reminder.js';

export type RecordedCompletionDependencies = {
  cultivationLogEntryRepository: CultivationLogEntryRepository;
  gardenAccess: GardenAccess;
};

export class RecordedCompletion {
  private readonly cultivationLogEntryRepository: CultivationLogEntryRepository;
  private readonly gardenAccess: GardenAccess;

  constructor({
    cultivationLogEntryRepository,
    gardenAccess
  }: RecordedCompletionDependencies) {
    this.cultivationLogEntryRepository = cultivationLogEntryRepository;
    this.gardenAccess = gardenAccess;
  }

  /**
   * An entry recorded again with the id of a deleted one is another entry, and
   * only the instant tells them apart.
   */
  async entriesOf({
    recordedEntryIds = [],
    resolvedAt,
    userId: ownerId
  }: Reminder): Promise<CultivationLogEntry[]> {
    const entries: CultivationLogEntry[] = [];

    for (const id of recordedEntryIds) {
      const entry = await this.cultivationLogEntryRepository.findOwnedById(
        id,
        ownerId
      ); // NOSONAR: MongoDB client sessions cannot execute concurrent operations within a transaction
      if (entry && entry.recordedAt.getTime() === resolvedAt?.getTime()) {
        entries.push(entry);
      }
    }

    return entries;
  }

  async canDeleteAll(
    entries: readonly CultivationLogEntry[],
    person: GardenAuthor
  ): Promise<boolean> {
    for (const entry of entries) {
      const access = await deletionAccessOf(entry, person, this.gardenAccess); // NOSONAR: MongoDB client sessions cannot execute concurrent operations within a transaction
      if (access !== 'open') return false;
    }

    return true;
  }

  /** The refusal does not say which entry it is, nor whether it can be seen. */
  async ensureDeletableBy(
    entries: readonly CultivationLogEntry[],
    person: GardenAuthor
  ): Promise<void> {
    if (await this.canDeleteAll(entries, person)) return;

    throw new DomainForbiddenException(
      'You cannot change the completion of this reminder'
    );
  }

  /** Call it inside a unit of work. One that is already gone is no error. */
  async deleteAll(entries: readonly CultivationLogEntry[]): Promise<void> {
    for (const { id, userId } of entries) {
      await this.cultivationLogEntryRepository.deleteOwned(id, userId); // NOSONAR: MongoDB client sessions cannot execute concurrent operations within a transaction
    }
  }
}
