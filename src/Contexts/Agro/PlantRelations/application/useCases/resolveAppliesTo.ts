import { deriveGenus } from '../../../../../shared/domain/utils/deriveGenus.js';
import type { PlantTaxonomy } from '../../../Plants/application/queries/index.js';
import type {
  AppliesToScope,
  PlantRelationFilter
} from '../../domain/entities/types/PlantRelationFilter.js';
import type {
  TaxonomicScopePrimitives,
  TaxonomicSourceScopePrimitives
} from '../../domain/valueObjects/types/TaxonomicScopePrimitives.js';
import type {
  AppliesRole,
  AppliesVia,
  PlantRelationReadView
} from '../queries/index.js';

// The genus derivation is a shared botanical rule (plant catalog and relations
// derive it identically); re-exported so existing importers keep their path.
export { deriveGenus } from '../../../../../shared/domain/utils/deriveGenus.js';

/** Narrower tiers shadow broader ones; a tie between sides is won by `target`. */
const SPECIFICITY: Record<AppliesVia, number> = {
  plant: 3,
  genus: 2,
  family: 1,
  all: 0
};

const includesId = (ids: readonly string[], id: string | undefined): boolean =>
  id !== undefined &&
  ids.some((candidate) => candidate.toLowerCase() === id.toLowerCase());

const matchVia = (
  scope: TaxonomicSourceScopePrimitives | TaxonomicScopePrimitives,
  appliesTo: AppliesToScope
): AppliesVia | undefined => {
  switch (scope.scope) {
    case 'plant':
      return includesId(appliesTo.plantIds, scope.value) ? 'plant' : undefined;
    case 'genus':
      return scope.value !== undefined && appliesTo.genera.includes(scope.value)
        ? 'genus'
        : undefined;
    case 'family':
      return includesId(appliesTo.familyIds, scope.value)
        ? 'family'
        : undefined;
    case 'all':
      return 'all';
    default:
      return undefined;
  }
};

/**
 * Tags a relation with the tier (`appliesVia`) and side (`role`) through which
 * the queried plant matched. Every relation returned by an `appliesToPlantId`
 * `eq` query matches at least one side, so `via`/`role` are always resolved; on the
 * unexpected miss the view is returned unchanged.
 */
export const annotateAppliesTo = (
  view: PlantRelationReadView,
  appliesTo: AppliesToScope
): PlantRelationReadView => {
  const sourceVia = matchVia(view.source, appliesTo);
  const targetVia = matchVia(view.target, appliesTo);

  let via: AppliesVia | undefined;
  let role: AppliesRole | undefined;

  if (sourceVia !== undefined) {
    via = sourceVia;
    role = 'source';
  }

  if (
    targetVia !== undefined &&
    (via === undefined || SPECIFICITY[targetVia] >= SPECIFICITY[via])
  ) {
    via = targetVia;
    role = 'target';
  }

  if (via === undefined || role === undefined) return view;

  return { ...view, appliesVia: via, role };
};

/** The plants an `appliesToPlantId` filter names, lower-cased and distinct. */
export const requestedPlantIds = (
  filter: PlantRelationFilter | undefined
): string[] | undefined => {
  const requested = filter?.appliesToPlantId;
  const ids = requested?.eq !== undefined ? [requested.eq] : requested?.in;

  return ids && [...new Set(ids.map((id) => id.toLowerCase()))];
};

const distinct = (values: readonly (string | undefined)[]): string[] => [
  ...new Set(values.filter((value) => value !== undefined))
];

/**
 * Every requested id stays in `plantIds`, so an unknown or deleted plant still
 * matches the plant and broadcast tiers rather than failing.
 */
export const toAppliesToScope = (
  plantIds: string[],
  taxonomies: readonly PlantTaxonomy[]
): AppliesToScope => ({
  plantIds,
  genera: distinct(
    taxonomies.map(({ scientificName }) => deriveGenus(scientificName))
  ),
  familyIds: distinct(taxonomies.map(({ familyId }) => familyId))
});
