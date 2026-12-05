import type { ExactFilter } from '../../../../../../shared/domain/query/interfaces/ExactFilter.js';
import type {
  TaxonomicScopeType,
  TaxonomicSourceScopeType
} from '../../valueObjects/types/TaxonomicScopePrimitives.js';
import type { PlantRelationMechanism } from './PlantRelationMechanism.js';
import type { PlantRelationType } from './PlantRelationType.js';

/**
 * The requested plants resolved to the taxonomic coordinates a relation can
 * match them by. Built by the application layer (the query mapper does no IO):
 * every requested id, plus the genera and families of the stored ones.
 */
export interface AppliesToScope {
  plantIds: string[];
  genera: string[];
  familyIds: string[];
}

export interface PlantRelationFilter {
  sourcePlantId?: ExactFilter<string> | undefined;
  targetPlantId?: ExactFilter<string> | undefined;
  plantId?: ExactFilter<string> | undefined;
  sourceScope?: ExactFilter<TaxonomicSourceScopeType> | undefined;
  targetScope?: ExactFilter<TaxonomicScopeType> | undefined;
  genus?: ExactFilter<string> | undefined;
  familyId?: ExactFilter<string> | undefined;
  type?: ExactFilter<PlantRelationType> | undefined;
  mechanism?: ExactFilter<PlantRelationMechanism> | undefined;
  /**
   * Transport input: the plant (`eq`) or plants (`in`) to resolve. The
   * application layer expands it into `appliesTo` before the query reaches
   * persistence; the query mapper ignores this field.
   */
  appliesToPlantId?: ExactFilter<string> | undefined;
  /**
   * Resolved "applies to these plants" scope. One OR clause, so a single query
   * selects, counts and pages the union: any requested plant as source OR
   * target through any tier, plus broadcast (`target.scope = all`).
   */
  appliesTo?: AppliesToScope | undefined;
}
