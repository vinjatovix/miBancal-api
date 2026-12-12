import type { PaginatedResult } from '../../../../../shared/domain/query/interfaces/PaginatedResult.js';
import type { ReadOptions } from '../../../../../shared/domain/query/interfaces/QueryOptions.js';
import type { UserSessionInfo } from '../../../../Auth/application/index.js';
import {
  cacheAside,
  catalogListKey,
  catalogNamespace,
  type CacheRepository
} from '../../../../shared/application/cache/index.js';
import type { AnomalyFilter } from '../../domain/entities/types/AnomalyFilter.js';
import { AnomalyStatus } from '../../domain/entities/types/AnomalyStatus.js';
import type {
  AnomalyField,
  AnomalyReadRepository,
  AnomalyRelation,
  AnomalySparseView,
  RemedySummaryReader
} from '../queries/index.js';
import { canSeeDeletedAnomalies } from './canSeeDeletedAnomalies.js';
import {
  embedRemedySummaries,
  embedsRemedies
} from './embedRemedySummaries.js';
import type { ListAnomaliesDto } from './interfaces/ListAnomaliesDto.js';

export type ListAnomaliesDependencies = {
  anomalyReadRepository: AnomalyReadRepository;
  remedySummaryReader: RemedySummaryReader;
  cacheRepository: CacheRepository;
  cacheCatalogTtlSeconds: number;
};

export class ListAnomalies {
  private readonly anomalyReadRepository: AnomalyReadRepository;
  private readonly remedySummaryReader: RemedySummaryReader;
  private readonly cacheRepository: CacheRepository;
  private readonly cacheCatalogTtlSeconds: number;

  constructor({
    anomalyReadRepository,
    remedySummaryReader,
    cacheRepository,
    cacheCatalogTtlSeconds
  }: ListAnomaliesDependencies) {
    this.anomalyReadRepository = anomalyReadRepository;
    this.remedySummaryReader = remedySummaryReader;
    this.cacheRepository = cacheRepository;
    this.cacheCatalogTtlSeconds = cacheCatalogTtlSeconds;
  }

  async execute(
    user: UserSessionInfo | undefined,
    dto?: ListAnomaliesDto
  ): Promise<PaginatedResult<AnomalySparseView>> {
    const options = dto?.query ?? {};
    const { include: _include, ...query } = options;
    const userFilters = query.filter ?? {};
    const isPrivilegedRead = canSeeDeletedAnomalies(user);

    if (isPrivilegedRead) {
      const page = await this.anomalyReadRepository.findAll({
        ...query,
        filter: userFilters
      });
      return this.withRemedies(page, options);
    }

    const filter: AnomalyFilter = {
      ...userFilters,
      status: { eq: AnomalyStatus.ACTIVE }
    };
    const effectiveQuery = { ...query, filter };
    const generation = await this.cacheRepository.currentGeneration(
      catalogNamespace('anomalies')
    );
    const key = catalogListKey('anomalies', generation, effectiveQuery);

    const page = await cacheAside(
      this.cacheRepository,
      key,
      this.cacheCatalogTtlSeconds,
      () => this.anomalyReadRepository.findAll(effectiveQuery)
    );

    return this.withRemedies(page, options);
  }

  private async withRemedies(
    page: PaginatedResult<AnomalySparseView>,
    options: ReadOptions<AnomalyField, AnomalyRelation>
  ): Promise<PaginatedResult<AnomalySparseView>> {
    if (!embedsRemedies(options)) return page;

    return {
      ...page,
      data: await embedRemedySummaries(page.data, this.remedySummaryReader)
    };
  }
}
