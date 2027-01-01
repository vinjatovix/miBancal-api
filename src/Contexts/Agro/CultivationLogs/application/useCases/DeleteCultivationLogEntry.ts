import type { UnitOfWork } from '../../../../shared/application/interfaces/index.js';
import { ensureFound } from '../../../../shared/application/utils/ensureFound.js';
import { DomainForbiddenException } from '../../../../shared/domain/errors/index.js';
import type { BedRepository } from '../../../Beds/domain/repositories/interfaces/BedRepository.js';
import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import type { PlantInstanceRepository } from '../../../PlantInstances/domain/repositories/interfaces/PlantInstanceRepository.js';
import type { CultivationLogEntry } from '../../domain/entities/CultivationLogEntry.js';
import type { CultivationLogEntryRepository } from '../../domain/repositories/interfaces/CultivationLogEntryRepository.js';
import type { DeleteCultivationLogEntryInput } from './interfaces/DeleteCultivationLogEntryInput.js';

export type DeleteCultivationLogEntryDependencies = {
  cultivationLogEntryRepository: CultivationLogEntryRepository;
  gardenAccess: GardenAccess;
  bedRepository: BedRepository;
  plantInstanceRepository: PlantInstanceRepository;
  unitOfWork: UnitOfWork;
  clock: () => Date;
};

export class DeleteCultivationLogEntry {
  private readonly cultivationLogEntryRepository: CultivationLogEntryRepository;
  private readonly gardenAccess: GardenAccess;
  private readonly bedRepository: BedRepository;
  private readonly plantInstanceRepository: PlantInstanceRepository;
  private readonly unitOfWork: UnitOfWork;
  private readonly clock: () => Date;

  constructor({
    cultivationLogEntryRepository,
    gardenAccess,
    bedRepository,
    plantInstanceRepository,
    unitOfWork,
    clock
  }: DeleteCultivationLogEntryDependencies) {
    this.cultivationLogEntryRepository = cultivationLogEntryRepository;
    this.gardenAccess = gardenAccess;
    this.bedRepository = bedRepository;
    this.plantInstanceRepository = plantInstanceRepository;
    this.unitOfWork = unitOfWork;
    this.clock = clock;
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

    if (entry.type === 'sowing') await this.deleteSowing(entry, username);
    else await this.deleteStored(entry);
  }

  private async deleteStored(entry: CultivationLogEntry): Promise<void> {
    const wasDeleted = await this.cultivationLogEntryRepository.deleteOwned(
      entry.id,
      entry.userId
    );

    ensureFound(wasDeleted ? entry : null, 'CultivationLogEntry', entry.id);
  }

  // Read again after the counter of the bed: a crop that joined the sowing
  // meanwhile would stay confirmed without an entry.
  private async deleteSowing(
    { id, userId, bedId }: CultivationLogEntry,
    username: string
  ): Promise<void> {
    await this.unitOfWork.run(async () => {
      await this.bedRepository.raiseSowingsRevision([bedId], userId);
      const sowing = ensureFound(
        await this.cultivationLogEntryRepository.findOwnedById(id, userId),
        'CultivationLogEntry',
        id
      );
      await this.deleteStored(sowing);
      await this.plantInstanceRepository.takeBackSowings(
        sowing.namedCropIds ?? [],
        userId,
        { by: username, at: this.clock() }
      );
    });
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
