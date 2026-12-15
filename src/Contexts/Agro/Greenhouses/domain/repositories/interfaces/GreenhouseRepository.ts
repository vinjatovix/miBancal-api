import type { PaginatedResult } from '../../../../../../shared/domain/query/interfaces/PaginatedResult.js';
import type { QueryOptions } from '../../../../../../shared/domain/query/interfaces/QueryOptions.js';
import type { Nullable } from '../../../../../../shared/domain/types/Nullable.js';
import type { WriteOutcome } from '../../../../../shared/domain/repositories/WriteOutcome.js';
import type { Greenhouse } from '../../entities/Greenhouse.js';
import type { GreenhousePrimitives } from '../../entities/types/GreenhousePrimitives.js';

export type GreenhouseListOptions = Pick<
  QueryOptions<never>,
  'pagination' | 'sort'
>;

export interface GreenhouseRepository {
  /** Insert-only: the id is made by the client; a used id answers 409. */
  create(greenhouse: Greenhouse): Promise<void>;
  findOwnedActiveById(
    id: string,
    locationId: string,
    userId: string
  ): Promise<Nullable<Greenhouse>>;
  /** Active greenhouses of the location, oldest first. */
  findActiveByLocation(
    locationId: string,
    userId: string
  ): Promise<Greenhouse[]>;
  /** Active greenhouses of the location, newest first unless `sort` says otherwise. */
  findActiveByLocationPaginated(
    locationId: string,
    userId: string,
    options: GreenhouseListOptions
  ): Promise<PaginatedResult<Greenhouse>>;
  /** Every greenhouse of the owner, deleted ones included, oldest first. */
  findAllOwnedBy(userId: string): Promise<Greenhouse[]>;
  /** The subset of `ids` in storage, of any user and deleted ones included. */
  findExistingIds(ids: string[]): Promise<string[]>;
  updateWithDiff(
    current: GreenhousePrimitives,
    updated: GreenhousePrimitives
  ): Promise<WriteOutcome>;
  /**
   * Writes the placement of each greenhouse against the version it was read at;
   * one that changed meanwhile throws `concurrentModification`.
   */
  updateCanvasStates(greenhouses: readonly Greenhouse[]): Promise<void>;
}
