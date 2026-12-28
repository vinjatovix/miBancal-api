import { asClass, type NameAndRegistrationPair } from 'awilix';
import type { Document } from 'mongodb';

import type { ContainerCradle } from '../../../../../src/apps/agroApi/container.js';
import type { Bed } from '../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import type { BedProps } from '../../../../../src/Contexts/Agro/Beds/domain/entities/types/BedProps.js';
import type { BedRepository } from '../../../../../src/Contexts/Agro/Beds/domain/repositories/interfaces/BedRepository.js';
import { MongoCultivationLogEntryRepository } from '../../../../../src/Contexts/Agro/CultivationLogs/infrastructure/persistence/MongoCultivationLogEntryRepository.js';
import type { Location } from '../../../../../src/Contexts/Agro/Locations/domain/entities/Location.js';
import type { MongoLocationDocument } from '../../../../../src/Contexts/Agro/Locations/infrastructure/persistence/types/MongoLocationDocument.js';
import type { PlantInstance } from '../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import { PlantInstanceLifecycleStatus } from '../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import type { PlantInstanceProps } from '../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/PlantInstanceProps.js';
import { PlantQueryMapper } from '../../../../../src/Contexts/Agro/Plants/infrastructure/persistence/mongo/mappers/PlantQueryMapper.js';
import { MongoPlantRepository } from '../../../../../src/Contexts/Agro/Plants/infrastructure/persistence/mongo/MongoPlantRepository.js';
import { MongoReminderRepository } from '../../../../../src/Contexts/Agro/Reminders/infrastructure/persistence/MongoReminderRepository.js';
import type { UnitOfWork } from '../../../../../src/Contexts/shared/application/interfaces/index.js';
import { toMongoId } from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import type { DbTestContext } from '../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { gardenAccessComponents } from './gardenAccessComponents.js';
import { SharedGarden } from './SharedGarden.js';

const COLLECTIONS = [
  'locations',
  'beds',
  'plant_instances',
  'cultivation_log_entries',
  'reminders',
  'outbox'
] as const;

export class ForcedFailure extends Error {}

export const handoverComponents =
  (): NameAndRegistrationPair<ContainerCradle> => ({
    ...gardenAccessComponents(),
    plantQueryMapper: asClass(PlantQueryMapper).singleton(),
    plantRepository: asClass(MongoPlantRepository).singleton(),
    reminderRepository: asClass(MongoReminderRepository).singleton(),
    cultivationLogEntryRepository: asClass(
      MongoCultivationLogEntryRepository
    ).singleton()
  });

/** A giver with a location of their own, who edits one of the receiver. */
export class StoredHandoverGarden {
  private constructor(
    private readonly garden: SharedGarden,
    private readonly context: DbTestContext
  ) {}

  static async in(context: DbTestContext): Promise<StoredHandoverGarden> {
    const garden = new SharedGarden();
    const { container } = context;
    for (const location of [garden.shared, garden.editorsOwn]) {
      await container.resolve('locationRepository').create(location);
    }
    const accesses = await garden.locationAccessRepository.findAllByEditor(
      garden.editor.id
    );
    for (const access of accesses) {
      await container.resolve('locationAccessRepository').create(access);
    }

    return new StoredHandoverGarden(garden, context);
  }

  get giver(): SharedGarden['editor'] {
    return this.garden.editor;
  }

  get receiver(): SharedGarden['owner'] {
    return this.garden.owner;
  }

  get origin(): Location {
    return this.garden.editorsOwn;
  }

  get destination(): Location {
    return this.garden.shared;
  }

  async addBed(
    location: Location,
    overrides: Partial<BedProps> = {}
  ): Promise<Bed> {
    const bed = this.garden.addBed(location, overrides);
    await this.context.container
      .resolve<BedRepository>('bedRepository')
      .save(bed);

    return bed;
  }

  async addCrop(
    bed: Bed,
    overrides: Partial<PlantInstanceProps> = {}
  ): Promise<PlantInstance> {
    const crop = this.garden.addCrop(bed, overrides);
    await this.context.container.resolve('plantInstanceRepository').save(crop);

    return crop;
  }

  async endAccess(): Promise<void> {
    await this.context.container
      .resolve('locationAccessRepository')
      .deleteAllByLocation(this.destination.id);
  }

  /** Its deletion before it reaches the access, which goes later. */
  async deleteDestination(): Promise<void> {
    await this.context.db
      .collection<MongoLocationDocument>('locations')
      .updateOne(
        { _id: toMongoId(this.destination.id) },
        { $set: { status: 'deleted', deletedAt: new Date().toISOString() } }
      );
  }

  everythingStored(): Promise<Document[][]> {
    return Promise.all(
      COLLECTIONS.map((name) =>
        this.context.db.collection(name).find().sort({ _id: 1 }).toArray()
      )
    );
  }

  /** Runs `change` once, after the checks and before the transaction. */
  afterTheChecks(change: () => Promise<unknown>): void {
    const unitOfWork = this.context.container.resolve<UnitOfWork>('unitOfWork');
    const run = unitOfWork.run.bind(unitOfWork);
    jest.spyOn(unitOfWork, 'run').mockImplementationOnce(async (work) => {
      await change();
      return run(work);
    });
  }

  async activeCropsOf({ id }: { id: string }): Promise<PlantInstance[]> {
    const crops = await this.context.container
      .resolve('plantInstanceRepository')
      .findAllOwnedBy(id);

    return crops.filter(
      ({ instanceStatus }) =>
        instanceStatus === PlantInstanceLifecycleStatus.ACTIVE
    );
  }
}
