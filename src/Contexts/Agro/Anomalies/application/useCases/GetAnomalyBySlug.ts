import type { ReadOptions } from '../../../../../shared/domain/query/interfaces/QueryOptions.js';
import type { UserSessionInfo } from '../../../../Auth/application/index.js';
import {
  cacheAside,
  catalogIdKey,
  catalogSlugKey,
  type CacheRepository
} from '../../../../shared/application/cache/index.js';
import { ensureFound } from '../../../../shared/application/utils/ensureFound.js';
import { UuidValidator } from '../../../../shared/domain/valueObject/index.js';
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

export type GetAnomalyBySlugDependencies = {
  anomalyReadRepository: AnomalyReadRepository;
  remedySummaryReader: RemedySummaryReader;
  cacheRepository: CacheRepository;
  cacheCatalogTtlSeconds: number;
};

export class GetAnomalyBySlug {
  private readonly anomalyReadRepository: AnomalyReadRepository;
  private readonly remedySummaryReader: RemedySummaryReader;
  private readonly cacheRepository: CacheRepository;
  private readonly cacheCatalogTtlSeconds: number;

  constructor({
    anomalyReadRepository,
    remedySummaryReader,
    cacheRepository,
    cacheCatalogTtlSeconds
  }: GetAnomalyBySlugDependencies) {
    this.anomalyReadRepository = anomalyReadRepository;
    this.remedySummaryReader = remedySummaryReader;
    this.cacheRepository = cacheRepository;
    this.cacheCatalogTtlSeconds = cacheCatalogTtlSeconds;
  }

  async execute(
    idOrSlug: string,
    user: UserSessionInfo | undefined,
    options: ReadOptions<AnomalyField, AnomalyRelation> = {}
  ): Promise<AnomalySparseView> {
    const { include: _include, ...readOptions } = options;
    const isPrivilegedRead = canSeeDeletedAnomalies(user);
    const isSparseFieldRead = readOptions.fields !== undefined;
    const shouldBypassCatalogCache = isPrivilegedRead || isSparseFieldRead;
    const byId = UuidValidator.isValid(idOrSlug);

    if (shouldBypassCatalogCache) {
      const found = ensureFound(
        await this.readFor(idOrSlug, byId, isPrivilegedRead, readOptions),
        'Anomaly',
        idOrSlug,
        byId ? undefined : 'slug'
      );
      return this.withRemedies(found, options);
    }

    const key = byId
      ? catalogIdKey('anomalies', idOrSlug)
      : catalogSlugKey('anomalies', idOrSlug);

    const cached = await cacheAside(
      this.cacheRepository,
      key,
      this.cacheCatalogTtlSeconds,
      async () =>
        ensureFound(
          await this.readFor(idOrSlug, byId, false, {}),
          'Anomaly',
          idOrSlug,
          byId ? undefined : 'slug'
        )
    );

    return this.withRemedies(cached, options);
  }

  private async withRemedies(
    view: AnomalySparseView,
    options: ReadOptions<AnomalyField, AnomalyRelation>
  ): Promise<AnomalySparseView> {
    if (!embedsRemedies(options)) return view;

    const [embedded = view] = await embedRemedySummaries(
      [view],
      this.remedySummaryReader
    );
    return embedded;
  }

  private readFor(
    idOrSlug: string,
    byId: boolean,
    canSeeDeleted: boolean,
    options: ReadOptions<AnomalyField>
  ): Promise<AnomalySparseView | null> {
    if (byId) {
      return canSeeDeleted
        ? this.anomalyReadRepository.findById(idOrSlug, options)
        : this.anomalyReadRepository.findActiveById(idOrSlug, options);
    }
    return canSeeDeleted
      ? this.anomalyReadRepository.findBySlug(idOrSlug, options)
      : this.anomalyReadRepository.findActiveBySlug(idOrSlug, options);
  }
}
