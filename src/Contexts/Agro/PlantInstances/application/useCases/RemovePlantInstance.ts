import type { UserSessionInfo } from '../../../../Auth/application/index.js';
import type { EventBus } from '../../../../shared/application/eventBus/index.js';
import type { UnitOfWork } from '../../../../shared/application/interfaces/index.js';
import { ensureFound } from '../../../../shared/application/utils/ensureFound.js';
import { ensureVersion } from '../../../../shared/application/utils/ensureVersion.js';
import type { BedRepository } from '../../../Beds/domain/repositories/interfaces/BedRepository.js';
import type { PlantInstanceRepository } from '../../domain/repositories/interfaces/PlantInstanceRepository.js';
import { type CropEndingInput, parseCropEnding } from './parseCropEnding.js';

export type RemovePlantInstanceDependencies = {
  bedRepository: BedRepository;
  plantInstanceRepository: PlantInstanceRepository;
  unitOfWork: UnitOfWork;
  eventBus: EventBus;
};

export class RemovePlantInstance {
  private readonly bedRepository: BedRepository;
  private readonly plantInstanceRepository: PlantInstanceRepository;
  private readonly unitOfWork: UnitOfWork;
  private readonly eventBus: EventBus;

  constructor({
    bedRepository,
    plantInstanceRepository,
    unitOfWork,
    eventBus
  }: RemovePlantInstanceDependencies) {
    this.bedRepository = bedRepository;
    this.plantInstanceRepository = plantInstanceRepository;
    this.unitOfWork = unitOfWork;
    this.eventBus = eventBus;
  }

  async execute(
    id: string,
    user: UserSessionInfo,
    expectedVersions: readonly number[],
    ending: CropEndingInput
  ): Promise<void> {
    const parsedEnding = parseCropEnding(ending);
    const crop = ensureFound(
      await this.plantInstanceRepository.findOwnedActiveById(id, user.id),
      'PlantInstance',
      id
    );
    ensureVersion(crop.version, expectedVersions, 'PlantInstance', id);

    const bed = ensureFound(
      await this.bedRepository.findOwnedActiveById(crop.bedId, user.id),
      'Bed',
      crop.bedId
    );

    const currentPrimitives = crop.toPrimitives();
    crop.markAsRemoved(parsedEnding, user.username, new Date());
    const updatedPrimitives = crop.toPrimitives();
    // Pulled before `run` because the unit of work may retry its callback.
    const events = crop.pullDomainEvents();

    // The bed version raise, the removal and its announcement commit together or not at all.
    await this.unitOfWork.run(async () => {
      await this.bedRepository.conditionalIncrementVersion(bed.id, bed.version);
      await this.plantInstanceRepository.updateWithDiff(
        currentPrimitives,
        updatedPrimitives
      );
      await this.eventBus.publish(events);
    });
  }
}
