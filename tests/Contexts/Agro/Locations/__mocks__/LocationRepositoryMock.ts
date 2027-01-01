import type { Location } from '../../../../../src/Contexts/Agro/Locations/domain/entities/Location.js';
import type { LocationFilter } from '../../../../../src/Contexts/Agro/Locations/domain/entities/types/LocationFilter.js';
import type { LocationPrimitives } from '../../../../../src/Contexts/Agro/Locations/domain/entities/types/LocationPrimitives.js';
import type { LocationRepository } from '../../../../../src/Contexts/Agro/Locations/domain/repositories/interfaces/LocationRepository.js';
import { locationDomainMapper } from '../../../../../src/Contexts/Agro/Locations/mappers/locationDomainMapper.js';
import type { PaginatedResult } from '../../../../../src/shared/domain/query/interfaces/PaginatedResult.js';
import type { QueryOptions } from '../../../../../src/shared/domain/query/interfaces/QueryOptions.js';
import type { Nullable } from '../../../../../src/shared/domain/types/Nullable.js';
import { BaseMongoCrudRepositoryMock } from '../../__mocks__/BaseMongoCrudRepositoryMock.js';

export class LocationRepositoryMock
  extends BaseMongoCrudRepositoryMock<Location, LocationPrimitives>
  implements LocationRepository
{
  private readonly findOwnedActiveByIdMock = jest.fn();
  private readonly findActiveByNameForOwnerMock = jest.fn();
  private readonly findOwnedByIdsMock = jest.fn();

  async create(location: Location): Promise<void> {
    await this.save(location);
  }

  findOwnedActiveById(id: string, userId: string): Promise<Nullable<Location>> {
    this.findOwnedActiveByIdMock(id, userId);
    this.readCalls.findOwnedActiveById += 1;

    const location = this.storage.get(id);

    return Promise.resolve(
      location && this.isActive(location) && location.userId === userId
        ? this.toDomain(this.toPrimitives(location))
        : null
    );
  }

  conditionalIncrementVersion(
    id: string,
    expectedVersion: number
  ): Promise<void> {
    const location = this.storage.get(id);
    if (
      !location ||
      !this.isActive(location) ||
      location.version !== expectedVersion
    ) {
      return Promise.reject(
        new Error(`Location was modified concurrently: ${id}`)
      );
    }
    const primitives = this.toPrimitives(location);
    primitives.version += 1;
    this.storage.set(id, this.toDomain(primitives));
    return Promise.resolve();
  }

  /** Locations whose sharing guard was reserved, in order. */
  readonly reservedSharingGuards: string[] = [];

  reserveSharingGuard(id: string, ownerId: string): Promise<boolean> {
    this.reservedSharingGuards.push(id);
    const location = this.storage.get(id);
    if (location === undefined) return Promise.resolve(false);

    return Promise.resolve(
      location.userId === ownerId && this.isActive(location)
    );
  }

  findActiveByNameForOwner(
    userId: string,
    name: string
  ): Promise<Nullable<Location>> {
    this.findActiveByNameForOwnerMock(userId, name);

    const match = Array.from(this.storage.values()).find(
      (location) =>
        location.userId === userId &&
        this.isActive(location) &&
        location.name.toLocaleLowerCase('es') === name.toLocaleLowerCase('es')
    );

    return Promise.resolve(
      match ? this.toDomain(this.toPrimitives(match)) : null
    );
  }

  findOwnedByIds(ids: string[], userId: string): Promise<Location[]> {
    this.findOwnedByIdsMock(ids, userId);
    const idSet = new Set(ids);

    return Promise.resolve(
      Array.from(this.storage.values())
        .filter(
          (location) => idSet.has(location.id) && location.userId === userId
        )
        .map((location) => this.toDomain(this.toPrimitives(location)))
    );
  }

  findOwnedByIdsCalls(): Array<[string[], string]> {
    return this.findOwnedByIdsMock.mock.calls as Array<[string[], string]>;
  }

  findActiveByIdsForOwner(ids: string[], userId: string): Promise<Location[]> {
    const idSet = new Set(ids);
    return Promise.resolve(
      Array.from(this.storage.values()).filter(
        (location) =>
          idSet.has(location.id) &&
          location.userId === userId &&
          this.isActive(location)
      )
    );
  }

  readonly listedOwnedOrShared: Array<{
    userId: string;
    sharedIds: readonly string[];
    options: Omit<QueryOptions<LocationFilter>, 'filter'>;
  }> = [];

  listOwnedOrShared(
    userId: string,
    sharedIds: readonly string[],
    options: Omit<QueryOptions<LocationFilter>, 'filter'> = {}
  ): Promise<PaginatedResult<Location>> {
    this.listedOwnedOrShared.push({ userId, sharedIds, options });
    const data = Array.from(this.storage.values()).filter(
      (location) =>
        this.isActive(location) &&
        (location.userId === userId || sharedIds.includes(location.id))
    );

    return Promise.resolve({
      data,
      pagination: {
        page: 1,
        limit: 25,
        totalPages: 1,
        totalItems: data.length
      }
    });
  }

  readonly foundOwnedOrShared: Array<{
    userId: string;
    sharedIds: readonly string[];
  }> = [];

  findAllOwnedOrShared(
    userId: string,
    sharedIds: readonly string[]
  ): Promise<Location[]> {
    this.foundOwnedOrShared.push({ userId, sharedIds });

    return Promise.resolve(
      Array.from(this.storage.values()).filter(
        (location) =>
          this.isActive(location) &&
          (location.userId === userId || sharedIds.includes(location.id))
      )
    );
  }

  findAllOwnedBy(userId: string): Promise<Location[]> {
    return Promise.resolve(
      Array.from(this.storage.values())
        .filter((location) => location.userId === userId)
        .map((location) => this.toDomain(this.toPrimitives(location)))
    );
  }

  protected toDomain(primitives: LocationPrimitives): Location {
    return locationDomainMapper.fromPrimitives(primitives);
  }

  protected toPrimitives(entity: Location): LocationPrimitives {
    return locationDomainMapper.toPrimitives(entity);
  }

  protected entityName(): string {
    return 'Location';
  }

  protected isActive(location: Location): boolean {
    return location.status !== 'deleted';
  }

  assertFindOwnedActiveByIdHasBeenCalledWith(id: string, userId: string): void {
    expect(this.findOwnedActiveByIdMock).toHaveBeenCalledWith(id, userId);
  }

  assertFindActiveByNameForOwnerHasBeenCalledWith(
    userId: string,
    name: string
  ): void {
    expect(this.findActiveByNameForOwnerMock).toHaveBeenCalledWith(
      userId,
      name
    );
  }
}
