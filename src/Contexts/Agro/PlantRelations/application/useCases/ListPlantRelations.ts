import type { PaginatedResult } from '../../../../../shared/domain/query/interfaces/PaginatedResult.js';
import type { PlantReadRepository } from '../../../Plants/application/queries/index.js';
import type {
  AppliesToScope,
  PlantRelationFilter
} from '../../domain/entities/types/PlantRelationFilter.js';
import type {
  FamilySummaryReader,
  PlantRelationReadRepository,
  PlantRelationReadView,
  PlantSummaryReader
} from '../queries/index.js';
import {
  embedFamilySummaries,
  embedsFamilies
} from './embedFamilySummaries.js';
import { embedPlantSummaries, embedsPlants } from './embedPlantSummaries.js';
import type { ListPlantRelationsDto } from './interfaces/ListPlantRelationsDto.js';
import {
  annotateAppliesTo,
  requestedPlantIds,
  toAppliesToScope
} from './resolveAppliesTo.js';

export type ListPlantRelationsDependencies = {
  plantRelationReadRepository: PlantRelationReadRepository;
  plantSummaryReader: PlantSummaryReader;
  familySummaryReader: FamilySummaryReader;
  plantReadRepository: PlantReadRepository;
};

export class ListPlantRelations {
  private readonly plantRelationReadRepository: PlantRelationReadRepository;
  private readonly plantSummaryReader: PlantSummaryReader;
  private readonly familySummaryReader: FamilySummaryReader;
  private readonly plantReadRepository: PlantReadRepository;

  constructor({
    plantRelationReadRepository,
    plantSummaryReader,
    familySummaryReader,
    plantReadRepository
  }: ListPlantRelationsDependencies) {
    this.plantRelationReadRepository = plantRelationReadRepository;
    this.plantSummaryReader = plantSummaryReader;
    this.familySummaryReader = familySummaryReader;
    this.plantReadRepository = plantReadRepository;
  }

  async execute(
    dto?: ListPlantRelationsDto
  ): Promise<PaginatedResult<PlantRelationReadView>> {
    const options = dto?.query ?? {};
    const { include, filter, ...rest } = options;

    const appliesTo = await this.resolveAppliesTo(requestedPlantIds(filter));
    const resolvedFilter = this.withAppliesTo(filter, appliesTo);

    const page = await this.plantRelationReadRepository.findAll({
      ...rest,
      ...(resolvedFilter !== undefined ? { filter: resolvedFilter } : {})
    });

    const withPlants = embedsPlants(include)
      ? await embedPlantSummaries(page.data, this.plantSummaryReader, include)
      : page.data;

    const embedded = embedsFamilies(include)
      ? await embedFamilySummaries(
          withPlants,
          this.familySummaryReader,
          include
        )
      : withPlants;

    const data =
      appliesTo !== undefined && filter?.appliesToPlantId?.eq !== undefined
        ? embedded.map((view) => annotateAppliesTo(view, appliesTo))
        : embedded;

    return { ...page, data };
  }

  private async resolveAppliesTo(
    plantIds: string[] | undefined
  ): Promise<AppliesToScope | undefined> {
    if (plantIds === undefined) return undefined;

    const taxonomies =
      await this.plantReadRepository.findTaxonomiesByIds(plantIds);

    return toAppliesToScope(plantIds, taxonomies);
  }

  private withAppliesTo(
    filter: PlantRelationFilter | undefined,
    appliesTo: AppliesToScope | undefined
  ): PlantRelationFilter | undefined {
    if (filter === undefined) {
      return appliesTo !== undefined ? { appliesTo } : undefined;
    }

    const { appliesToPlantId: _appliesToPlantId, ...rest } = filter;

    return appliesTo !== undefined ? { ...rest, appliesTo } : rest;
  }
}
