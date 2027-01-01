import type { UnitOfWork } from '../../../../shared/application/interfaces/index.js';
import { ensureFound } from '../../../../shared/application/utils/ensureFound.js';
import type { BedRepository } from '../../../Beds/domain/repositories/interfaces/BedRepository.js';
import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import type { PlantInstanceRepository } from '../../../PlantInstances/domain/repositories/interfaces/PlantInstanceRepository.js';
import type { CultivationLogEntry } from '../../domain/entities/CultivationLogEntry.js';
import type { CultivationLogEntryRepository } from '../../domain/repositories/interfaces/CultivationLogEntryRepository.js';
import type {
  EntryDeletion,
  EntryDeletionFollower
} from '../interfaces/EntryDeletionFollower.js';
import { ensureDeletable } from '../services/deletionAccess.js';
import type { DeleteCultivationLogEntryInput } from './interfaces/DeleteCultivationLogEntryInput.js';

export type DeleteCultivationLogEntryDependencies = {
  cultivationLogEntryRepository: CultivationLogEntryRepository;
  gardenAccess: GardenAccess;
  bedRepository: BedRepository;
  plantInstanceRepository: PlantInstanceRepository;
  entryDeletionFollower: EntryDeletionFollower;
  unitOfWork: UnitOfWork;
  clock: () => Date;
};

type Deletion = EntryDeletion & { readonly reopenReminders: boolean };

export class DeleteCultivationLogEntry {
  private readonly cultivationLogEntryRepository: CultivationLogEntryRepository;
  private readonly gardenAccess: GardenAccess;
  private readonly bedRepository: BedRepository;
  private readonly plantInstanceRepository: PlantInstanceRepository;
  private readonly entryDeletionFollower: EntryDeletionFollower;
  private readonly unitOfWork: UnitOfWork;
  private readonly clock: () => Date;

  constructor({
    cultivationLogEntryRepository,
    gardenAccess,
    bedRepository,
    plantInstanceRepository,
    entryDeletionFollower,
    unitOfWork,
    clock
  }: DeleteCultivationLogEntryDependencies) {
    this.cultivationLogEntryRepository = cultivationLogEntryRepository;
    this.gardenAccess = gardenAccess;
    this.bedRepository = bedRepository;
    this.plantInstanceRepository = plantInstanceRepository;
    this.entryDeletionFollower = entryDeletionFollower;
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute({
    id,
    userId,
    username,
    reopenReminders = false
  }: DeleteCultivationLogEntryInput): Promise<void> {
    const entry = ensureFound(
      await this.cultivationLogEntryRepository.findOfAnyOwnerById(id),
      'CultivationLogEntry',
      id
    );
    await ensureDeletable(entry, { userId, username }, this.gardenAccess);

    const deletion: Deletion = {
      entry,
      userId,
      actor: username,
      at: this.clock(),
      reopenReminders
    };

    if (entry.type === 'sowing') {
      await this.unitOfWork.run(() => this.deleteSowing(deletion));
    } else if (reopenReminders) {
      await this.unitOfWork.run(() => this.deleteAndReopen(deletion));
    } else {
      await this.deleteStored(entry);
    }
  }

  private async deleteAndReopen({
    reopenReminders,
    ...deletion
  }: Deletion): Promise<void> {
    await this.deleteStored(deletion.entry);
    if (reopenReminders) await this.entryDeletionFollower.follow(deletion);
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
  private async deleteSowing(deletion: Deletion): Promise<void> {
    const { id, userId: ownerId, bedId } = deletion.entry;
    await this.bedRepository.raiseSowingsRevision([bedId], ownerId);
    const sowing = ensureFound(
      await this.cultivationLogEntryRepository.findOwnedById(id, ownerId),
      'CultivationLogEntry',
      id
    );

    await this.deleteAndReopen({ ...deletion, entry: sowing });
    await this.plantInstanceRepository.takeBackSowings(
      sowing.namedCropIds ?? [],
      ownerId,
      { by: deletion.actor, at: deletion.at }
    );
  }
}
