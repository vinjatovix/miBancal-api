import type { PaginatedResult } from '../../../../../shared/domain/query/interfaces/PaginatedResult.js';
import type { QueryOptions } from '../../../../../shared/domain/query/interfaces/QueryOptions.js';
import type { SeedLot } from '../../domain/entities/SeedLot.js';
import type { SeedLotFilter } from '../../domain/entities/types/SeedLotFilter.js';
import type { SeedLotRepository } from '../../domain/repositories/interfaces/SeedLotRepository.js';

export type ListSeedLotsDependencies = {
  seedLotRepository: SeedLotRepository;
};

export type ListSeedLotsOptions = Omit<
  QueryOptions<SeedLotFilter>,
  'filter'
> & {
  filter?: Omit<SeedLotFilter, 'userId'>;
};

export class ListSeedLots {
  private readonly seedLotRepository: SeedLotRepository;

  constructor({ seedLotRepository }: ListSeedLotsDependencies) {
    this.seedLotRepository = seedLotRepository;
  }

  async execute(
    userId: string,
    options: ListSeedLotsOptions = {}
  ): Promise<PaginatedResult<SeedLot>> {
    // Owner scoping is never client-settable: `userId` always wins over any
    // filter the request could otherwise carry.
    return this.seedLotRepository.listOwned({
      ...options,
      filter: { ...options.filter, userId: { eq: userId } }
    });
  }
}
