import { ensureFound } from '../../../../shared/application/utils/ensureFound.js';
import type { CultivationLogEntry } from '../../domain/entities/CultivationLogEntry.js';
import type { CultivationLogEntryRepository } from '../../domain/repositories/interfaces/CultivationLogEntryRepository.js';

export type GetCultivationLogEntryByIdDependencies = {
  cultivationLogEntryRepository: CultivationLogEntryRepository;
};

export class GetCultivationLogEntryById {
  private readonly cultivationLogEntryRepository: CultivationLogEntryRepository;

  constructor({
    cultivationLogEntryRepository
  }: GetCultivationLogEntryByIdDependencies) {
    this.cultivationLogEntryRepository = cultivationLogEntryRepository;
  }

  async execute(id: string, userId: string): Promise<CultivationLogEntry> {
    return ensureFound(
      await this.cultivationLogEntryRepository.findOwnedById(id, userId),
      'CultivationLogEntry',
      id
    );
  }
}
