import { ensureFound } from '../../../../shared/application/utils/ensureFound.js';
import { ensureDeletable } from '../../../CultivationLogs/application/services/deletionAccess.js';
import type { CultivationLogEntryRepository } from '../../../CultivationLogs/domain/repositories/interfaces/CultivationLogEntryRepository.js';
import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import type { GardenAuthor } from '../../../shared/domain/GardenAuthor.js';
import type { Reminder } from '../../domain/entities/Reminder.js';
import type { RemindersClosedByEntry } from '../services/RemindersClosedByEntry.js';

export type PreviewEntryDeletionInput = GardenAuthor & {
  readonly id: string;
};

export type PreviewEntryDeletionDependencies = {
  cultivationLogEntryRepository: CultivationLogEntryRepository;
  gardenAccess: GardenAccess;
  remindersClosedByEntry: RemindersClosedByEntry;
};

export class PreviewEntryDeletion {
  private readonly cultivationLogEntryRepository: CultivationLogEntryRepository;
  private readonly gardenAccess: GardenAccess;
  private readonly remindersClosedByEntry: RemindersClosedByEntry;

  constructor({
    cultivationLogEntryRepository,
    gardenAccess,
    remindersClosedByEntry
  }: PreviewEntryDeletionDependencies) {
    this.cultivationLogEntryRepository = cultivationLogEntryRepository;
    this.gardenAccess = gardenAccess;
    this.remindersClosedByEntry = remindersClosedByEntry;
  }

  async execute({
    id,
    userId,
    username
  }: PreviewEntryDeletionInput): Promise<Reminder[]> {
    const entry = ensureFound(
      await this.cultivationLogEntryRepository.findOfAnyOwnerById(id),
      'CultivationLogEntry',
      id
    );
    await ensureDeletable(entry, { userId, username }, this.gardenAccess);

    return this.remindersClosedByEntry.reopenableBy(entry, userId);
  }
}
