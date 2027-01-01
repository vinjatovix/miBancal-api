import type { Bed } from '../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import type { BedFilter } from '../../../../../src/Contexts/Agro/Beds/domain/entities/types/BedFilter.js';
import type { BedPrimitives } from '../../../../../src/Contexts/Agro/Beds/domain/entities/types/BedPrimitives.js';
import type {
  BedRef,
  BedRepository,
  SharedLocations
} from '../../../../../src/Contexts/Agro/Beds/domain/repositories/interfaces/BedRepository.js';
import { bedDomainMapper } from '../../../../../src/Contexts/Agro/Beds/mappers/bedDomainMapper.js';
import { DomainConflictException } from '../../../../../src/Contexts/shared/domain/errors/index.js';
import type { Nullable } from '../../../../../src/shared/domain/types/Nullable.js';
import { BaseMongoCrudRepositoryMock } from '../../__mocks__/BaseMongoCrudRepositoryMock.js';

export class BedRepositoryMock
  extends BaseMongoCrudRepositoryMock<Bed, BedPrimitives>
  implements BedRepository
{
  private readonly findOwnedActiveByIdMock = jest.fn();
  private readonly findOwnedActiveByIdsMock = jest.fn();
  private readonly findOwnedByIdsMock = jest.fn();
  public saveManyCalls: Bed[][] = [];
  public canvasStateCalls: Bed[][] = [];
  private forceConfirmVersionConflict = false;

  simulateConfirmVersionConflict(): void {
    this.forceConfirmVersionConflict = true;
  }

  saveMany(beds: Bed[]): Promise<void> {
    this.saveManyCalls.push(beds);
    for (const bed of beds) {
      if (this.storage.has(bed.id)) {
        return Promise.reject(
          new DomainConflictException(`Duplicate document with id ${bed.id}`)
        );
      }
      void this.save(bed);
    }
    return Promise.resolve();
  }

  findExistingIds(ids: string[]): Promise<string[]> {
    const existing = [...new Set(ids)].filter((id) => this.storage.has(id));
    return Promise.resolve(existing);
  }

  readonly raisedSowingsRevisions: { ids: string[]; userId: string }[] = [];

  raiseSowingsRevision(ids: readonly string[], userId: string): Promise<void> {
    this.raisedSowingsRevisions.push({ ids: [...ids], userId });
    return Promise.resolve();
  }

  confirmVersion(id: string, version: number): Promise<void> {
    const bed = this.storage.get(id);
    if (
      this.forceConfirmVersionConflict ||
      !bed ||
      !this.isActive(bed) ||
      bed.version !== version
    ) {
      return Promise.reject(
        new DomainConflictException(`Bed was modified concurrently: ${id}`, {
          conflictType: 'concurrentModification',
          bedId: id
        })
      );
    }
    return Promise.resolve();
  }

  findOwnedActiveById(id: string, userId: string): Promise<Nullable<Bed>> {
    this.findOwnedActiveByIdMock(id, userId);
    this.readCalls.findOwnedActiveById += 1;

    const bed = this.storage.get(id);

    return Promise.resolve(
      bed && this.isActive(bed) && bed.userId === userId
        ? this.toDomain(this.toPrimitives(bed))
        : null
    );
  }

  findActiveByLocation(locationId: string, userId: string): Promise<Bed[]> {
    return Promise.resolve(
      Array.from(this.storage.values())
        .filter(
          (bed) =>
            bed.userId === userId &&
            bed.locationId === locationId &&
            this.isActive(bed)
        )
        .map((bed) => this.toDomain(this.toPrimitives(bed)))
    );
  }

  findOfAnyOwnerByIds(ids: readonly string[]): Promise<Bed[]> {
    this.anyOwnerQueries.push([...ids]);

    return Promise.resolve(
      [...new Set(ids)]
        .flatMap((id) => this.storage.get(id) ?? [])
        .map((bed) => this.toDomain(this.toPrimitives(bed)))
    );
  }

  readonly sharedLocationQueries: SharedLocations[][] = [];

  findActiveRefsBySharedLocations(
    shared: readonly SharedLocations[]
  ): Promise<BedRef[]> {
    this.sharedLocationQueries.push([...shared]);
    const isShared = ({ userId, locationId }: Bed): boolean =>
      locationId !== null &&
      shared.some(
        ({ ownerId, locationIds }) =>
          ownerId === userId && locationIds.includes(locationId)
      );

    return Promise.resolve(
      Array.from(this.storage.values())
        .filter((bed) => this.isActive(bed) && isShared(bed))
        .map(({ id, userId }) => ({ id, ownerId: userId }))
    );
  }

  findOwnedActiveByIds(ids: string[], userId: string): Promise<Bed[]> {
    this.findOwnedActiveByIdsMock(ids, userId);

    return Promise.resolve(
      [...new Set(ids)]
        .map((id) => this.storage.get(id))
        .filter(
          (bed): bed is Bed =>
            bed !== undefined && this.isActive(bed) && bed.userId === userId
        )
        .map((bed) => this.toDomain(this.toPrimitives(bed)))
    );
  }

  findOwnedByIds(ids: string[], userId: string): Promise<Bed[]> {
    this.findOwnedByIdsMock(ids, userId);

    return Promise.resolve(
      [...new Set(ids)]
        .map((id) => this.storage.get(id))
        .filter((bed) => bed !== undefined)
        .filter((bed) => bed.userId === userId)
        .map((bed) => this.toDomain(this.toPrimitives(bed)))
    );
  }

  findAllOwnedBy(userId: string): Promise<Bed[]> {
    return Promise.resolve(
      Array.from(this.storage.values())
        .filter((bed) => bed.userId === userId)
        .map((bed) => this.toDomain(this.toPrimitives(bed)))
    );
  }

  findOwnedByIdsCalls(): Array<[string[], string]> {
    return this.findOwnedByIdsMock.mock.calls as Array<[string[], string]>;
  }

  conditionalIncrementVersion(
    id: string,
    expectedVersion: number
  ): Promise<void> {
    const bed = this.storage.get(id);
    if (!bed || !this.isActive(bed) || bed.version !== expectedVersion) {
      return Promise.reject(
        new DomainConflictException(`Bed was modified concurrently: ${id}`, {
          conflictType: 'concurrentModification',
          bedId: id
        })
      );
    }
    const primitives = this.toPrimitives(bed);
    primitives.version += 1;
    this.storage.set(id, this.toDomain(primitives));
    return Promise.resolve();
  }

  findByUserId(userId: string, filter?: BedFilter): Promise<Bed[]> {
    const locationIdFilter = filter?.locationId;
    const targetLocationId =
      typeof locationIdFilter === 'object' &&
      // eslint-disable-next-line sonarjs/different-types-comparison -- runtime null guard: typeof null is object, so the explicit null check the static type omits is required
      locationIdFilter !== null &&
      'eq' in locationIdFilter
        ? locationIdFilter.eq
        : locationIdFilter;

    const beds = Array.from(this.storage.values()).filter((bed) => {
      const matchesUser = bed.userId === userId && this.isActive(bed);
      if (!matchesUser) return false;
      if (targetLocationId !== undefined) {
        // eslint-disable-next-line sonarjs/different-types-comparison -- intentional value comparison: operands share their runtime representation; only the nominal/nullable type difference is flagged
        return bed.locationId === targetLocationId;
      }
      return true;
    });
    return Promise.resolve(beds);
  }

  updateCanvasStates(beds: readonly Bed[]): Promise<void> {
    this.canvasStateCalls.push([...beds]);
    const stale = beds.find(
      (bed) => this.storage.get(bed.id)?.version !== bed.version
    );
    if (stale) {
      return Promise.reject(
        new DomainConflictException(
          `Bed was modified concurrently: ${stale.id}`,
          { conflictType: 'concurrentModification', bedId: stale.id }
        )
      );
    }

    for (const bed of beds) {
      const primitives = this.toPrimitives(bed);
      primitives.version += 1;
      this.addToStorage(this.toDomain(primitives));
    }
    return Promise.resolve();
  }

  protected toDomain(primitives: BedPrimitives): Bed {
    return bedDomainMapper.fromPrimitives(primitives);
  }

  protected toPrimitives(entity: Bed): BedPrimitives {
    return bedDomainMapper.toPrimitives(entity);
  }

  protected entityName(): string {
    return 'Bed';
  }

  protected isActive(bed: Bed): boolean {
    return !bed.isDeleted;
  }

  assertFindOwnedActiveByIdHasBeenCalledWith(id: string, userId: string): void {
    expect(this.findOwnedActiveByIdMock).toHaveBeenCalledWith(id, userId);
  }

  assertFindOwnedActiveByIdsCalledWith(ids: string[], userId: string): void {
    expect(this.findOwnedActiveByIdsMock).toHaveBeenCalledWith(
      expect.arrayContaining(ids),
      userId
    );
  }

  assertFindOwnedActiveByIdsCalledTimes(times: number): void {
    expect(this.findOwnedActiveByIdsMock).toHaveBeenCalledTimes(times);
  }
}
