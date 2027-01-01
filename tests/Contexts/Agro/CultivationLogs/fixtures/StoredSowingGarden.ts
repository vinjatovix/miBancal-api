import { asClass, type NameAndRegistrationPair } from 'awilix';
import type { Document } from 'mongodb';

import type { ContainerCradle } from '../../../../../src/apps/agroApi/container.js';
import type { Bed } from '../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import { DeleteCultivationLogEntry } from '../../../../../src/Contexts/Agro/CultivationLogs/application/useCases/index.js';
import type { CultivationLogEntry } from '../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/CultivationLogEntry.js';
import {
  CROP_START_LOG_TYPES,
  type CultivationLogType
} from '../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/types/index.js';
import {
  PlacePlantInstanceBatch,
  type PlacePlantInstanceBatchItemInput,
  RemovePlantInstanceBatch,
  type RemovePlantInstanceBatchInput,
  UpdatePlantInstance,
  UpdatePlantInstanceBatch,
  type UpdatePlantInstanceInput
} from '../../../../../src/Contexts/Agro/PlantInstances/application/useCases/index.js';
import type { PlantInstance } from '../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import type { PlantInstanceProps } from '../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { randomPlantInstanceId } from '../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import { createPlantId } from '../../../../../src/Contexts/Agro/Plants/domain/PlantId.js';
import type { PlantRepository } from '../../../../../src/Contexts/Agro/Plants/domain/repositories/interfaces/PlantRepository.js';
import { MongoSeedLotRepository } from '../../../../../src/Contexts/Agro/SeedLots/infrastructure/persistence/MongoSeedLotRepository.js';
import type { UserSessionInfo } from '../../../../../src/Contexts/Auth/application/index.js';
import type { DbTestContext } from '../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import {
  handoverComponents,
  StoredHandoverGarden
} from '../../LocationSharing/fixtures/StoredHandoverGarden.js';
import { PlantFactory } from '../../Plants/domain/mothers/PlantFactory.js';

const COLLECTIONS = [
  'beds',
  'plant_instances',
  'cultivation_log_entries',
  'outbox'
] as const;

const SOWN_AT_THE_NURSERY = '2026-04-01';

export const sowingComponents =
  (): NameAndRegistrationPair<ContainerCradle> => ({
    ...handoverComponents(),
    seedLotLookup: asClass(MongoSeedLotRepository).singleton(),
    placePlantInstanceBatch: asClass(PlacePlantInstanceBatch),
    updatePlantInstance: asClass(UpdatePlantInstance),
    updatePlantInstanceBatch: asClass(UpdatePlantInstanceBatch),
    removePlantInstanceBatch: asClass(RemovePlantInstanceBatch),
    deleteCultivationLogEntry: asClass(DeleteCultivationLogEntry)
  });

export type Pause = {
  /** Settles when the paused call is about to run. */
  readonly reached: Promise<void>;
  readonly resume: () => void;
};

const signal = (): { sent: Promise<void>; send: () => void } => {
  let send = (): void => undefined;
  const sent = new Promise<void>((resolve) => {
    send = resolve;
  });

  return { sent, send: () => send() };
};

/** Holds the next call of `method` until it is resumed; the later ones run. */
export const pauseNext = <T extends object>(
  target: T,
  method: keyof T & string
): Pause => {
  const host = target as Record<
    string,
    (...args: unknown[]) => Promise<unknown>
  >;
  const run = host[method]?.bind(target);
  const reached = signal();
  const resumed = signal();
  jest.spyOn(host, method).mockImplementationOnce(async (...args) => {
    reached.send();
    await resumed.sent;

    return run?.(...args);
  });

  return { reached: reached.sent, resume: resumed.send };
};

/** The shared garden of an owner and an editor, who sow and plant in it. */
export class StoredSowingGarden {
  private constructor(
    private readonly garden: StoredHandoverGarden,
    private readonly context: DbTestContext,
    readonly plantId: string
  ) {}

  static async in(context: DbTestContext): Promise<StoredSowingGarden> {
    const plant = PlantFactory.random();
    await context.container
      .resolve<PlantRepository>('plantRepository')
      .save(plant);

    return new StoredSowingGarden(
      await StoredHandoverGarden.in(context),
      context,
      plant.id
    );
  }

  get owner(): UserSessionInfo {
    return this.garden.receiver;
  }

  get editor(): UserSessionInfo {
    return this.garden.giver;
  }

  addBed(): Promise<Bed> {
    return this.garden.addBed(this.garden.destination);
  }

  addCrop(
    bed: Bed,
    overrides: Partial<PlantInstanceProps> = {}
  ): Promise<PlantInstance> {
    return this.garden.addCrop(bed, {
      plantId: createPlantId(this.plantId),
      ...overrides
    });
  }

  sownItems(count: number, sownAt: string): PlacePlantInstanceBatchItemInput[] {
    return Array.from({ length: count }, () => ({
      id: randomPlantInstanceId(),
      plantId: this.plantId,
      sownAt,
      sownHere: true
    }));
  }

  boughtItems(
    count: number,
    plantedAt: string,
    nursery?: string
  ): PlacePlantInstanceBatchItemInput[] {
    return Array.from({ length: count }, () => ({
      id: randomPlantInstanceId(),
      plantId: this.plantId,
      sownAt: SOWN_AT_THE_NURSERY,
      boughtSeedling: {
        plantedAt,
        ...(nursery !== undefined && { nursery })
      }
    }));
  }

  place(
    { id: bedId }: Bed,
    items: PlacePlantInstanceBatchItemInput[]
  ): Promise<PlantInstance[]> {
    return this.context.container
      .resolve('placePlantInstanceBatch')
      .execute({ bedId, items }, this.owner);
  }

  async change(
    id: string,
    changes: Omit<UpdatePlantInstanceInput, 'id'>,
    user = this.owner
  ): Promise<PlantInstance> {
    return this.context.container
      .resolve('updatePlantInstance')
      .execute({ id, ...changes }, user, [await this.versionOf(id)]);
  }

  async changeTogether(
    ids: readonly string[],
    changes: Omit<UpdatePlantInstanceInput, 'id'>
  ): Promise<void> {
    const items = await this.withVersions(ids);
    await this.context.container
      .resolve('updatePlantInstanceBatch')
      .execute(
        { items: items.map((item) => ({ ...item, ...changes })) },
        this.owner
      );
  }

  async remove(
    ids: readonly string[],
    ending: Omit<
      RemovePlantInstanceBatchInput['items'][number],
      'id' | 'version'
    >
  ): Promise<void> {
    const items = await this.withVersions(ids);
    await this.context.container
      .resolve('removePlantInstanceBatch')
      .execute(
        { items: items.map((item) => ({ ...item, ...ending })) },
        this.owner
      );
  }

  delete({ id }: { id: string }, user = this.owner): Promise<void> {
    return this.context.container
      .resolve('deleteCultivationLogEntry')
      .execute({ id, userId: user.id, username: user.username });
  }

  async sowings(): Promise<CultivationLogEntry[]> {
    return (await this.starts()).filter(({ type }) => type === 'sowing');
  }

  async plantings(): Promise<CultivationLogEntry[]> {
    return (await this.starts()).filter(
      ({ type }) => type === 'seedlingPlanting'
    );
  }

  async starts(): Promise<CultivationLogEntry[]> {
    const entries = await this.context.container
      .resolve('cultivationLogEntryRepository')
      .findAllOwnedBy(this.owner.id);
    const startTypes: readonly CultivationLogType[] = CROP_START_LOG_TYPES;

    return entries.filter(({ type }) => startTypes.includes(type));
  }

  activeCrops(): Promise<PlantInstance[]> {
    return this.garden.activeCropsOf(this.owner);
  }

  everythingStored(): Promise<Document[][]> {
    return Promise.all(
      COLLECTIONS.map((name) =>
        this.context.db.collection(name).find().sort({ _id: 1 }).toArray()
      )
    );
  }

  private async withVersions(
    ids: readonly string[]
  ): Promise<{ id: string; version: number }[]> {
    const versions = new Map(
      (await this.activeCrops()).map(({ id, version }) => [
        id as string,
        version
      ])
    );

    return ids.map((id) => ({ id, version: versions.get(id) ?? 0 }));
  }

  private async versionOf(id: string): Promise<number> {
    const [item] = await this.withVersions([id]);

    return item?.version ?? 0;
  }
}
