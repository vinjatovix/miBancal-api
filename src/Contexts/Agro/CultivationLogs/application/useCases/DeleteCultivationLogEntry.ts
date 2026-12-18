import { DomainNotFoundException } from '../../../../shared/domain/errors/index.js';
import type { CultivationLogEntryRepository } from '../../domain/repositories/interfaces/CultivationLogEntryRepository.js';

export type DeleteCultivationLogEntryDependencies = {
  cultivationLogEntryRepository: CultivationLogEntryRepository;
};

export class DeleteCultivationLogEntry {
  private readonly cultivationLogEntryRepository: CultivationLogEntryRepository;

  constructor({
    cultivationLogEntryRepository
  }: DeleteCultivationLogEntryDependencies) {
    this.cultivationLogEntryRepository = cultivationLogEntryRepository;
  }

  async execute(id: string, userId: string): Promise<void> {
    if (!(await this.cultivationLogEntryRepository.deleteOwned(id, userId))) {
      throw new DomainNotFoundException(`CultivationLogEntry not found: ${id}`);
    }
  }
}
