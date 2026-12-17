import type { UnitOfWork } from '../../../../shared/application/interfaces/index.js';
import type { OutboxRepository } from '../../../../shared/application/outbox/index.js';
import type { DomainEvent } from '../../../../shared/domain/events/index.js';
import type { BedRepository } from '../../../Beds/domain/repositories/interfaces/BedRepository.js';
import { bedDomainMapper } from '../../../Beds/mappers/bedDomainMapper.js';
import type { GreenhouseRepository } from '../../../Greenhouses/domain/repositories/interfaces/GreenhouseRepository.js';
import type { DeletedLocation } from '../queries/index.js';

export type LocationContentsCascadeDependencies = {
  unitOfWork: UnitOfWork;
  greenhouseRepository: GreenhouseRepository;
  bedRepository: BedRepository;
  outboxRepository: OutboxRepository;
};

export type LocationContentsDeletion = {
  deletedGreenhouses: number;
  deletedBeds: number;
};

export class LocationContentsCascade {
  private readonly unitOfWork: UnitOfWork;
  private readonly greenhouseRepository: GreenhouseRepository;
  private readonly bedRepository: BedRepository;
  private readonly outboxRepository: OutboxRepository;

  constructor({
    unitOfWork,
    greenhouseRepository,
    bedRepository,
    outboxRepository
  }: LocationContentsCascadeDependencies) {
    this.unitOfWork = unitOfWork;
    this.greenhouseRepository = greenhouseRepository;
    this.bedRepository = bedRepository;
    this.outboxRepository = outboxRepository;
  }

  async deleteContentsOf(
    location: DeletedLocation
  ): Promise<LocationContentsDeletion> {
    return this.unitOfWork.run(async () => {
      const deletedGreenhouses = await this.deleteGreenhouses(location);
      const deletedBeds = await this.deleteBeds(location);

      return { deletedGreenhouses, deletedBeds };
    });
  }

  private async deleteGreenhouses(location: DeletedLocation): Promise<number> {
    const greenhouses = await this.greenhouseRepository.findActiveByLocation(
      location.id,
      location.ownerId
    );

    for (const greenhouse of greenhouses) {
      const before = greenhouse.toPrimitives();
      greenhouse.markAsDeleted(location.deletedBy, location.deletedAt);
      await this.greenhouseRepository.updateWithDiff(
        before,
        greenhouse.toPrimitives()
      );
    }

    return greenhouses.length;
  }

  private async deleteBeds(location: DeletedLocation): Promise<number> {
    const beds = await this.bedRepository.findActiveByLocation(
      location.id,
      location.ownerId
    );

    const eventsToStage: DomainEvent[] = [];

    for (const bed of beds) {
      const before = bedDomainMapper.toPrimitives(bed);
      bed.markAsDeleted(location.deletedBy, location.deletedAt);
      const after = bedDomainMapper.toPrimitives(bed);
      await this.bedRepository.updateWithDiff(before, after);
      eventsToStage.push(...bed.pullDomainEvents());
    }

    if (eventsToStage.length > 0) {
      await this.outboxRepository.stage(eventsToStage);
    }

    return beds.length;
  }
}
