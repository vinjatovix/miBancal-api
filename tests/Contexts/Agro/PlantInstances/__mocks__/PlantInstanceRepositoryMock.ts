import { isDeepStrictEqual } from 'node:util';

import type { PlantInstance } from '../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import {
  CropEndReason,
  isPresenceEnd,
  PlantInstanceLifecycleStatus,
  type PlantInstancePrimitives
} from '../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import type {
  EndedStaySourceParams,
  ListPlantInstancesParams,
  PlantInstanceOutline,
  PlantInstanceRef,
  PlantInstanceRepository
} from '../../../../../src/Contexts/Agro/PlantInstances/domain/repositories/interfaces/PlantInstanceRepository.js';
import { plantInstanceDomainMapper } from '../../../../../src/Contexts/Agro/PlantInstances/mappers/plantInstanceDomainMapper.js';
import type { WriteOutcome } from '../../../../../src/Contexts/shared/domain/repositories/WriteOutcome.js';
import type { PaginatedResult } from '../../../../../src/shared/domain/query/interfaces/PaginatedResult.js';
import type { Nullable } from '../../../../../src/shared/domain/types/Nullable.js';

const detached = (instance: PlantInstance): PlantInstance =>
  plantInstanceDomainMapper.fromPrimitives(instance.toPrimitives());

const isInSharedBeds = (
  { userId, bedId }: PlantInstance,
  sharedBeds: ListPlantInstancesParams['sharedBeds'] = []
): boolean =>
  sharedBeds.some(
    ({ ownerId, bedIds }) => ownerId === userId && bedIds.includes(bedId)
  );

const removedByCascade = (
  instance: PlantInstance,
  removedAt: Date,
  updatedBy: string
): PlantInstance => {
  const primitives = instance.toPrimitives();

  return plantInstanceDomainMapper.fromPrimitives({
    ...primitives,
    instanceStatus: PlantInstanceLifecycleStatus.REMOVED,
    removedAt: removedAt.toISOString(),
    metadata: { ...primitives.metadata, updatedAt: removedAt, updatedBy },
    version: primitives.version + 1
  });
};

const seedSourceOf = ({
  seedLotId,
  holeId
}: PlantInstance): Pick<PlantInstanceOutline, 'seedLotId' | 'holeId'> => ({
  ...(seedLotId !== undefined && { seedLotId }),
  ...(holeId !== undefined && { holeId })
});

const outlineOf = (crop: PlantInstance): PlantInstanceOutline => {
  const plantedAt = crop.boughtSeedling?.plantedAt;
  const arrivedAt = crop.arrival?.arrivedAt;
  const { transplantedAt } = crop;

  return {
    id: crop.id,
    bedId: crop.bedId,
    plantId: crop.plantId,
    ...(crop.position && {
      position: { x: crop.position.x, y: crop.position.y }
    }),
    growthStatus: crop.growthStatus,
    version: crop.version,
    sownAt: crop.sownAt.toString(),
    ...(plantedAt !== undefined && {
      boughtSeedlingPlantedAt: plantedAt.toString()
    }),
    ...(arrivedAt !== undefined && { arrivedAt: arrivedAt.toString() }),
    ...(transplantedAt !== undefined && {
      transplantedAt: transplantedAt.toString()
    }),
    ...seedSourceOf(crop)
  };
};

export class PlantInstanceRepositoryMock implements PlantInstanceRepository {
  private readonly storage = new Map<string, PlantInstance>();
  public saveCalls: PlantInstance[] = [];
  public saveManyCalls: PlantInstance[][] = [];

  save(instance: PlantInstance): Promise<void> {
    this.saveCalls.push(instance);
    this.storage.set(instance.id, instance);
    return Promise.resolve();
  }

  saveMany(instances: PlantInstance[]): Promise<void> {
    this.saveManyCalls.push(instances);
    for (const instance of instances) {
      this.saveCalls.push(instance);
      this.storage.set(instance.id, instance);
    }
    return Promise.resolve();
  }

  updateWithDiff(
    current: PlantInstancePrimitives,
    updated: PlantInstancePrimitives
  ): Promise<WriteOutcome> {
    if (isDeepStrictEqual(current, updated)) {
      return Promise.resolve('unchanged');
    }
    this.storage.set(
      updated.id,
      plantInstanceDomainMapper.fromPrimitives({
        ...updated,
        version: current.version + 1
      })
    );
    return Promise.resolve('written');
  }

  takeBackSowings(
    ids: readonly string[],
    userId: string,
    { by, at }: { by: string; at: Date }
  ): Promise<void> {
    for (const crop of this.storage.values()) {
      const { sownHere, ...primitives } = crop.toPrimitives();
      if (
        sownHere &&
        ids.includes(crop.id) &&
        crop.userId === userId &&
        crop.instanceStatus === PlantInstanceLifecycleStatus.ACTIVE
      ) {
        this.storage.set(
          crop.id,
          plantInstanceDomainMapper.fromPrimitives({
            ...primitives,
            metadata: { ...primitives.metadata, updatedAt: at, updatedBy: by },
            version: primitives.version + 1
          })
        );
      }
    }
    return Promise.resolve();
  }

  readonly anyOwnerQueries: string[][] = [];

  findActiveOfAnyOwnerById(id: string): Promise<Nullable<PlantInstance>> {
    this.anyOwnerQueries.push([id]);
    const instance = this.storage.get(id);

    return Promise.resolve(
      instance?.instanceStatus === PlantInstanceLifecycleStatus.ACTIVE
        ? detached(instance)
        : null
    );
  }

  findActiveOfAnyOwnerByIds(ids: readonly string[]): Promise<PlantInstance[]> {
    this.anyOwnerQueries.push([...ids]);

    return Promise.resolve(
      Array.from(this.storage.values())
        .filter(
          (crop) =>
            ids.includes(crop.id) &&
            crop.instanceStatus === PlantInstanceLifecycleStatus.ACTIVE
        )
        .map(detached)
    );
  }

  findOfAnyOwnerById(id: string): Promise<Nullable<PlantInstance>> {
    this.anyOwnerQueries.push([id]);
    const instance = this.storage.get(id);

    return Promise.resolve(instance ? detached(instance) : null);
  }

  findOfAnyOwnerByIds(ids: readonly string[]): Promise<PlantInstance[]> {
    this.anyOwnerQueries.push([...ids]);

    return Promise.resolve(this.storedAmong(ids));
  }

  readonly ownedByIdsQueries: Array<{ ids: string[]; userId: string }> = [];

  findOwnedByIds(
    ids: readonly string[],
    userId: string
  ): Promise<PlantInstance[]> {
    this.ownedByIdsQueries.push({ ids: [...ids], userId });

    return Promise.resolve(
      this.storedAmong(ids).filter((crop) => crop.userId === userId)
    );
  }

  private storedAmong(ids: readonly string[]): PlantInstance[] {
    return Array.from(this.storage.values())
      .filter((crop) => ids.includes(crop.id))
      .map(detached);
  }

  readonly ownedByIdQueries: Array<{ id: string; userId: string }> = [];

  findOwnedById(id: string, userId: string): Promise<Nullable<PlantInstance>> {
    this.ownedByIdQueries.push({ id, userId });
    const instance = this.storage.get(id);
    if (instance === undefined) return Promise.resolve(null);

    return Promise.resolve(
      instance.userId === userId ? detached(instance) : null
    );
  }

  readonly listedWith: ListPlantInstancesParams[] = [];

  listOwnedActive(
    params: ListPlantInstancesParams
  ): Promise<PaginatedResult<PlantInstance>> {
    this.listedWith.push(params);
    let list = Array.from(this.storage.values()).filter(
      (c) =>
        c.instanceStatus === PlantInstanceLifecycleStatus.ACTIVE &&
        ((c.userId === params.userId &&
          (params.bedIds?.includes(c.bedId) ?? true)) ||
          isInSharedBeds(c, params.sharedBeds))
    );
    const { plantIds } = params;
    if (plantIds) {
      list = list.filter((c) => plantIds.includes(c.plantId));
    }
    return Promise.resolve({
      data: list.map(detached),
      pagination: {
        page: params.pagination.page ?? 1,
        limit: params.pagination.limit ?? 25,
        totalPages: 1,
        totalItems: list.length
      }
    });
  }

  findActiveByBedIds(
    bedIds: string[],
    userId: string
  ): Promise<PlantInstance[]> {
    return Promise.resolve(
      Array.from(this.storage.values())
        .filter(
          (c) =>
            c.userId === userId &&
            bedIds.includes(c.bedId) &&
            c.instanceStatus === PlantInstanceLifecycleStatus.ACTIVE
        )
        .map(detached)
    );
  }

  async findActiveRefsByBedIds(
    bedIds: string[],
    userId: string
  ): Promise<PlantInstanceRef[]> {
    const crops = await this.findActiveByBedIds(bedIds, userId);
    return crops.map((crop) => ({ id: crop.id, bedId: crop.bedId }));
  }

  findActiveOutlinesByBedIds(
    bedIds: string[],
    userId: string
  ): Promise<PlantInstanceOutline[]> {
    const crops = Array.from(this.storage.values()).filter(
      (c) =>
        c.userId === userId &&
        bedIds.includes(c.bedId) &&
        c.instanceStatus === PlantInstanceLifecycleStatus.ACTIVE
    );
    return Promise.resolve(crops.map(outlineOf));
  }

  findActiveByBedId(bedId: string, userId: string): Promise<PlantInstance[]> {
    return Promise.resolve(
      Array.from(this.storage.values())
        .filter(
          (c) =>
            c.userId === userId &&
            c.bedId === bedId &&
            c.instanceStatus === PlantInstanceLifecycleStatus.ACTIVE
        )
        .map(detached)
    );
  }

  hasCropRemovedAsThinnedSince(
    bedId: string,
    userId: string,
    since: Date
  ): Promise<boolean> {
    const sinceIso = since.toISOString();
    return Promise.resolve(
      Array.from(this.storage.values()).some(
        (crop) =>
          crop.userId === userId &&
          crop.bedId === bedId &&
          crop.endReason === CropEndReason.THINNED &&
          crop.removedAt !== undefined &&
          crop.removedAt.toISOString() >= sinceIso
      )
    );
  }

  readonly endedStaySourcesQueries: EndedStaySourceParams[] = [];

  findEndedStaySources(
    params: EndedStaySourceParams
  ): Promise<PlantInstance[]> {
    this.endedStaySourcesQueries.push(params);
    const {
      userId,
      bedIds,
      sharedBeds = [],
      includedPresenceEndReasons,
      enteredNotAfter
    } = params;
    const bedIdsOf = (crop: PlantInstance): readonly string[] =>
      [{ ownerId: userId, bedIds }, ...sharedBeds]
        .filter(({ ownerId }) => ownerId === crop.userId)
        .flatMap((place) => place.bedIds);
    const keepsEnd = (crop: PlantInstance): boolean =>
      !isPresenceEnd(crop.endReason) ||
      includedPresenceEndReasons.includes(crop.endReason);
    const removedFromBeds = (crop: PlantInstance): boolean =>
      crop.instanceStatus === PlantInstanceLifecycleStatus.REMOVED &&
      bedIdsOf(crop).includes(crop.bedId);
    const transplantedOutOfBeds = (crop: PlantInstance): boolean =>
      crop.transplants.some((move) => bedIdsOf(crop).includes(move.fromBedId));

    return Promise.resolve(
      Array.from(this.storage.values())
        .filter(
          (crop) =>
            keepsEnd(crop) &&
            (enteredNotAfter === undefined ||
              crop.sownAt.toString() <= enteredNotAfter) &&
            (removedFromBeds(crop) || transplantedOutOfBeds(crop))
        )
        .map(detached)
    );
  }

  markAllInBedAsRemoved(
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
        this.storage.set(id, removedByCascade(instance, removedAt, updatedBy));
        count++;
      }
    }
    return Promise.resolve(count);
  }

  readonly retiredWithBedQueries: {
    bedId: string;
    userId: string;
    deletedAt: Date;
  }[] = [];

  findIdsRetiredWithBed(
    bedId: string,
    userId: string,
    deletedAt: Date
  ): Promise<string[]> {
    this.retiredWithBedQueries.push({ bedId, userId, deletedAt });
    const wentAwayWithTheBed = (crop: PlantInstance): boolean =>
      crop.instanceStatus === PlantInstanceLifecycleStatus.ACTIVE ||
      (crop.endReason === undefined &&
        crop.removedAt !== undefined &&
        crop.removedAt >= deletedAt);

    return Promise.resolve(
      Array.from(this.storage.values())
        .filter(
          (crop) =>
            crop.userId === userId &&
            crop.bedId === bedId &&
            wentAwayWithTheBed(crop)
        )
        .map((crop) => crop.id)
    );
  }

  findAllOwnedBy(userId: string): Promise<PlantInstance[]> {
    return Promise.resolve(
      Array.from(this.storage.values())
        .filter((crop) => crop.userId === userId)
        .map(detached)
    );
  }

  assertFindIdsRetiredWithBedHasBeenCalledWith(
    bedId: string,
    userId: string,
    deletedAt: Date
  ): void {
    expect(this.retiredWithBedQueries).toContainEqual({
      bedId,
      userId,
      deletedAt
    });
  }

  addToStorage(instance: PlantInstance): void {
    this.storage.set(instance.id, instance);
  }

  getStored(id: string): PlantInstance | undefined {
    return this.storage.get(id);
  }
}
