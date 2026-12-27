import { ensureFound } from '../../../../shared/application/utils/ensureFound.js';
import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import type { CultivationLogEntryView } from '../../domain/entities/types/index.js';
import type { CultivationLogEntryRepository } from '../../domain/repositories/interfaces/CultivationLogEntryRepository.js';

export type GetCultivationLogEntryByIdDependencies = {
  cultivationLogEntryRepository: CultivationLogEntryRepository;
  gardenAccess: GardenAccess;
};

export class GetCultivationLogEntryById {
  private readonly cultivationLogEntryRepository: CultivationLogEntryRepository;
  private readonly gardenAccess: GardenAccess;

  constructor({
    cultivationLogEntryRepository,
    gardenAccess
  }: GetCultivationLogEntryByIdDependencies) {
    this.cultivationLogEntryRepository = cultivationLogEntryRepository;
    this.gardenAccess = gardenAccess;
  }

  async execute(id: string, userId: string): Promise<CultivationLogEntryView> {
    const entry = ensureFound(
      await this.cultivationLogEntryRepository.findOfAnyOwnerById(id),
      'CultivationLogEntry',
      id
    );
    const reach = await this.gardenAccess.reachOf(userId);

    return ensureFound(entry.seenFrom(reach), 'CultivationLogEntry', id);
  }
}
