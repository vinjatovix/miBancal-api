import type { PlantInstance } from '../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import type { PlantInstancePrimitives } from '../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/PlantInstancePrimitives.js';
import { PlantInstanceLifecycleStatus } from '../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/PlantLifecycleStatus.js';
import type {
  ListPlantInstancesParams,
  PlantInstanceOutline,
  PlantInstanceRef,
  PlantInstanceRepository
} from '../../../../../src/Contexts/Agro/PlantInstances/domain/repositories/interfaces/PlantInstanceRepository.js';
import { plantInstanceDomainMapper } from '../../../../../src/Contexts/Agro/PlantInstances/mappers/plantInstanceDomainMapper.js';
import type { WriteOutcome } from '../../../../../src/Contexts/shared/domain/repositories/WriteOutcome.js';
import type { PaginatedResult } from '../../../../../src/shared/domain/query/interfaces/PaginatedResult.js';
import type { Nullable } from '../../../../../src/shared/domain/types/Nullable.js';

export class PlantInstanceRepositoryMock implements PlantInstanceRepository {
  private readonly storage = new Map<string, PlantInstance>();
  public saveCalls: PlantInstance[] = [];
  public saveManyCalls: PlantInstance[][] = [];

  // eslint-disable-next-line @typescript-eslint/require-await
  async save(instance: PlantInstance): Promise<void> {
    this.saveCalls.push(instance);
    this.storage.set(instance.id, instance);
  }

  // eslint-disable-next-line @typescript-eslint/require-await
  async saveMany(instances: PlantInstance[]): Promise<void> {
    this.saveManyCalls.push(instances);
    for (const instance of instances) {
      this.saveCalls.push(instance);
      this.storage.set(instance.id, instance);
    }
  }

  // eslint-disable-next-line @typescript-eslint/require-await
  async updateWithDiff(
    current: PlantInstancePrimitives,
    updated: PlantInstancePrimitives
  ): Promise<WriteOutcome> {
    this.storage.set(
      updated.id,
      plantInstanceDomainMapper.fromPrimitives({
        ...updated,
        version: current.version + 1
      })
    );
    return 'written';
  }

  // eslint-disable-next-line @typescript-eslint/require-await
  async findOwnedActiveById(
    id: string,
    userId: string
  ): Promise<Nullable<PlantInstance>> {
    const instance = this.storage.get(id);
    if (
      !instance ||
      instance.userId !== userId ||
      instance.instanceStatus !== PlantInstanceLifecycleStatus.ACTIVE
    ) {
      return null;
    }
    return instance;
  }

  // eslint-disable-next-line @typescript-eslint/require-await
  async findOwnedActiveByIds(
    ids: string[],
    userId: string
  ): Promise<PlantInstance[]> {
    return Array.from(this.storage.values()).filter(
      (c) =>
        ids.includes(c.id) &&
        c.userId === userId &&
        c.instanceStatus === PlantInstanceLifecycleStatus.ACTIVE
    );
  }

  readonly listedWith: ListPlantInstancesParams[] = [];

  // eslint-disable-next-line @typescript-eslint/require-await
  async listOwnedActive(
    params: ListPlantInstancesParams
  ): Promise<PaginatedResult<PlantInstance>> {
    this.listedWith.push(params);
    let list = Array.from(this.storage.values()).filter(
      (c) =>
        c.userId === params.userId &&
        c.instanceStatus === PlantInstanceLifecycleStatus.ACTIVE
    );
    const { bedIds, plantIds } = params;
    if (bedIds) {
      list = list.filter((c) => bedIds.includes(c.bedId));
    }
    if (plantIds) {
      list = list.filter((c) => plantIds.includes(c.plantId));
    }
    return {
      data: list,
      pagination: {
        page: params.pagination.page ?? 1,
        limit: params.pagination.limit ?? 25,
        totalPages: 1,
        totalItems: list.length
      }
    };
  }

  // eslint-disable-next-line @typescript-eslint/require-await
  async findActiveByBedIds(
    bedIds: string[],
    userId: string
  ): Promise<PlantInstance[]> {
    return Array.from(this.storage.values()).filter(
      (c) =>
        c.userId === userId &&
        bedIds.includes(c.bedId) &&
        c.instanceStatus === PlantInstanceLifecycleStatus.ACTIVE
    );
  }

  async findActiveRefsByBedIds(
    bedIds: string[],
    userId: string
  ): Promise<PlantInstanceRef[]> {
    const crops = await this.findActiveByBedIds(bedIds, userId);
    return crops.map((crop) => ({ id: crop.id, bedId: crop.bedId }));
  }

  // eslint-disable-next-line @typescript-eslint/require-await
  async findActiveOutlinesByBedIds(
    bedIds: string[],
    userId: string
  ): Promise<PlantInstanceOutline[]> {
    const crops = Array.from(this.storage.values()).filter(
      (c) =>
        c.userId === userId &&
        bedIds.includes(c.bedId) &&
        c.instanceStatus === PlantInstanceLifecycleStatus.ACTIVE
    );
    return crops.map((crop) => ({
      id: crop.id,
      bedId: crop.bedId,
      plantId: crop.plantId,
      ...(crop.position && {
        position: { x: crop.position.x, y: crop.position.y }
      }),
      growthStatus: crop.growthStatus,
      version: crop.version
    }));
  }

  // eslint-disable-next-line @typescript-eslint/require-await
  async findActiveByBedId(
    bedId: string,
    userId: string
  ): Promise<PlantInstance[]> {
    return Array.from(this.storage.values()).filter(
      (c) =>
        c.userId === userId &&
        c.bedId === bedId &&
        c.instanceStatus === PlantInstanceLifecycleStatus.ACTIVE
    );
  }

  // eslint-disable-next-line @typescript-eslint/require-await
  async markAllInBedAsRemoved(
    bedId: string,
    userId: string,
    removedAt: Date,
    updatedBy: string
  ): Promise<number> {
    let count = 0;
    for (const [id, instance] of this.storage.entries()) {
      if (
        instance.bedId === bedId &&
        instance.userId === userId &&
        instance.instanceStatus === PlantInstanceLifecycleStatus.ACTIVE
      ) {
        instance.markAsRemoved(updatedBy, removedAt);
        this.storage.set(id, instance);
        count++;
      }
    }
    return count;
  }

  addToStorage(instance: PlantInstance): void {
    this.storage.set(instance.id, instance);
  }

  getStored(id: string): PlantInstance | undefined {
    return this.storage.get(id);
  }
}
