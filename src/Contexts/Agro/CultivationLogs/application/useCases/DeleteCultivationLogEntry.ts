import { ensureFound } from '../../../../shared/application/utils/ensureFound.js';
import { DomainForbiddenException } from '../../../../shared/domain/errors/index.js';
import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import type { CultivationLogEntry } from '../../domain/entities/CultivationLogEntry.js';
import type { CultivationLogEntryRepository } from '../../domain/repositories/interfaces/CultivationLogEntryRepository.js';
import type { DeleteCultivationLogEntryInput } from './interfaces/DeleteCultivationLogEntryInput.js';

export type DeleteCultivationLogEntryDependencies = {
  cultivationLogEntryRepository: CultivationLogEntryRepository;
  gardenAccess: GardenAccess;
};

export class DeleteCultivationLogEntry {
  private readonly cultivationLogEntryRepository: CultivationLogEntryRepository;
  private readonly gardenAccess: GardenAccess;

  constructor({
    cultivationLogEntryRepository,
    gardenAccess
  }: DeleteCultivationLogEntryDependencies) {
    this.cultivationLogEntryRepository = cultivationLogEntryRepository;
    this.gardenAccess = gardenAccess;
  }

  async execute({
    id,
    userId,
    username
  }: DeleteCultivationLogEntryInput): Promise<void> {
    const entry = ensureFound(
      await this.cultivationLogEntryRepository.findOfAnyOwnerById(id),
      'CultivationLogEntry',
      id
    );
    if (entry.userId !== userId) {
      await this.assertEditorMayDelete(entry, userId, username);
    }

    ensureFound(
      (await this.cultivationLogEntryRepository.deleteOwned(id, entry.userId))
        ? entry
        : null,
      'CultivationLogEntry',
      id
    );
  }

  private async assertEditorMayDelete(
    entry: CultivationLogEntry,
    userId: string,
    username: string
  ): Promise<void> {
    const reach = await this.gardenAccess.reachOf(userId);
    const { kind } = ensureFound(
      entry.seenFrom(reach),
      'CultivationLogEntry',
      entry.id
    );

    // Deleting a departure would also take the entry out of the log of a
    // garden that the editor cannot open. Nobody can write a handover down
    // again, so its author cannot take it from the owner either.
    if (
      kind === 'departure' ||
      entry.type === 'handover' ||
      entry.recordedBy !== username
    ) {
      throw new DomainForbiddenException('You cannot delete this entry');
    }
  }
}
