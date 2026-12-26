import type { LocationAccess } from '../../../../../src/Contexts/Agro/LocationSharing/domain/entities/LocationAccess.js';
import type { LocationAccessRepository } from '../../../../../src/Contexts/Agro/LocationSharing/domain/repositories/interfaces/LocationAccessRepository.js';
import { DomainConflictException } from '../../../../../src/Contexts/shared/domain/errors/index.js';
import type { PaginatedResult } from '../../../../../src/shared/domain/query/interfaces/PaginatedResult.js';
import type { PaginationParams } from '../../../../../src/shared/domain/query/interfaces/PaginationParams.js';
import type { Nullable } from '../../../../../src/shared/domain/types/Nullable.js';

const oldestFirst = (a: LocationAccess, b: LocationAccess): number =>
  a.since.getTime() - b.since.getTime() || a.id.localeCompare(b.id);

export class LocationAccessRepositoryMock implements LocationAccessRepository {
  private readonly storage = new Map<string, LocationAccess>();
  /** Names of the operations, in the order they ran. */
  readonly calls: string[] = [];

  create(access: LocationAccess): Promise<void> {
    this.calls.push('create');
    const taken = this.matching(
      ({ editorId, locationId }) =>
        editorId === access.editorId && locationId === access.locationId
    );
    if (taken.length > 0) {
      return Promise.reject(new DomainConflictException());
    }

    this.storage.set(access.id, access);
    return Promise.resolve();
  }

  findByEditorAndLocation(
    editorId: string,
    locationId: string
  ): Promise<Nullable<LocationAccess>> {
    this.calls.push('findByEditorAndLocation');
    const [access] = this.matching(
      (stored) =>
        stored.editorId === editorId && stored.locationId === locationId
    );

    return Promise.resolve(access ?? null);
  }

  findByEditorAndLocations(
    editorId: string,
    locationIds: readonly string[]
  ): Promise<LocationAccess[]> {
    this.calls.push('findByEditorAndLocations');

    return Promise.resolve(
      this.matching(
        (stored) =>
          stored.editorId === editorId &&
          locationIds.includes(stored.locationId)
      )
    );
  }

  findAllByEditor(editorId: string): Promise<LocationAccess[]> {
    this.calls.push('findAllByEditor');

    return Promise.resolve(
      this.matching((stored) => stored.editorId === editorId)
    );
  }

  findAllByOwner(ownerId: string): Promise<LocationAccess[]> {
    this.calls.push('findAllByOwner');

    return Promise.resolve(
      this.matching((stored) => stored.ownerId === ownerId)
    );
  }

  hasAccessToAnyLocationOf(
    editorId: string,
    ownerId: string
  ): Promise<boolean> {
    this.calls.push('hasAccessToAnyLocationOf');

    return Promise.resolve(
      this.matching(
        (stored) => stored.editorId === editorId && stored.ownerId === ownerId
      ).length > 0
    );
  }

  listByLocation(
    locationId: string,
    pagination?: PaginationParams
  ): Promise<PaginatedResult<LocationAccess>> {
    this.calls.push('listByLocation');
    const { page, limit } = pagination ?? { page: 1, limit: 25 };
    const all = this.matching((stored) => stored.locationId === locationId);

    return Promise.resolve({
      data: all.slice((page - 1) * limit, page * limit),
      pagination: {
        page,
        limit,
        totalPages: Math.ceil(all.length / limit),
        totalItems: all.length
      }
    });
  }

  findAllByLocation(locationId: string): Promise<LocationAccess[]> {
    this.calls.push('findAllByLocation');

    return Promise.resolve(
      this.matching((stored) => stored.locationId === locationId)
    );
  }

  countByLocation(locationId: string): Promise<number> {
    this.calls.push('countByLocation');

    return Promise.resolve(
      this.matching((stored) => stored.locationId === locationId).length
    );
  }

  deleteByIdAndLocation(
    id: string,
    locationId: string
  ): Promise<Nullable<LocationAccess>> {
    this.calls.push('deleteByIdAndLocation');

    return Promise.resolve(
      this.deleteFirst(
        (stored) => stored.id === id && stored.locationId === locationId
      )
    );
  }

  deleteByEditorAndLocation(
    editorId: string,
    locationId: string
  ): Promise<Nullable<LocationAccess>> {
    this.calls.push('deleteByEditorAndLocation');

    return Promise.resolve(
      this.deleteFirst(
        (stored) =>
          stored.editorId === editorId && stored.locationId === locationId
      )
    );
  }

  deleteAllByLocation(locationId: string): Promise<number> {
    this.calls.push('deleteAllByLocation');
    const ended = this.matching((stored) => stored.locationId === locationId);
    for (const { id } of ended) this.storage.delete(id);

    return Promise.resolve(ended.length);
  }

  addToStorage(access: LocationAccess): void {
    this.storage.set(access.id, access);
  }

  stored(): LocationAccess[] {
    return this.matching(() => true);
  }

  private matching(
    predicate: (access: LocationAccess) => boolean
  ): LocationAccess[] {
    return [...this.storage.values()].filter(predicate).sort(oldestFirst);
  }

  private deleteFirst(
    predicate: (access: LocationAccess) => boolean
  ): Nullable<LocationAccess> {
    const [access] = this.matching(predicate);
    if (access === undefined) return null;

    this.storage.delete(access.id);
    return access;
  }
}
