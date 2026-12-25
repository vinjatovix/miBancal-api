import type { PaginatedResult } from '../../../../../../shared/domain/query/interfaces/PaginatedResult.js';
import type { PaginationParams } from '../../../../../../shared/domain/query/interfaces/PaginationParams.js';
import type { Nullable } from '../../../../../../shared/domain/types/Nullable.js';
import type { LocationAccess } from '../../entities/LocationAccess.js';

/** Every operation joins the active unit of work, except the paginated list. */
export interface LocationAccessRepository {
  /** A second access of the same editor to the location throws a domain conflict. */
  create(access: LocationAccess): Promise<void>;
  findByEditorAndLocation(
    editorId: string,
    locationId: string
  ): Promise<Nullable<LocationAccess>>;
  findByEditorAndLocations(
    editorId: string,
    locationIds: readonly string[]
  ): Promise<LocationAccess[]>;
  /** Oldest first. */
  findAllByEditor(editorId: string): Promise<LocationAccess[]>;
  /** The accesses that others have to the locations of the owner, oldest first. */
  findAllByOwner(ownerId: string): Promise<LocationAccess[]>;
  hasAccessToAnyLocationOf(editorId: string, ownerId: string): Promise<boolean>;
  /** Oldest first. */
  listByLocation(
    locationId: string,
    pagination?: PaginationParams
  ): Promise<PaginatedResult<LocationAccess>>;
  /** Oldest first. */
  findAllByLocation(locationId: string): Promise<LocationAccess[]>;
  countByLocation(locationId: string): Promise<number>;
  /** Answers the deleted access, or `null` if the location has none with that id. */
  deleteByIdAndLocation(
    id: string,
    locationId: string
  ): Promise<Nullable<LocationAccess>>;
  /** Answers the deleted access, or `null` if the editor had none. */
  deleteByEditorAndLocation(
    editorId: string,
    locationId: string
  ): Promise<Nullable<LocationAccess>>;
  /** Answers how many accesses ended. */
  deleteAllByLocation(locationId: string): Promise<number>;
}
