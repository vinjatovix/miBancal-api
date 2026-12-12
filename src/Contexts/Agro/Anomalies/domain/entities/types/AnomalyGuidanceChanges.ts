import type { SupportResourcePrimitives } from '../../../../shared/domain/supportResource/index.js';
import type { PestEmergenceChanges } from '../../emergence/index.js';
import type {
  InfectionCriteriaChanges,
  RiskSeasonChanges
} from '../../weatherRisk/index.js';
import type { AnomalyCategory } from './AnomalyCategory.js';
import type { AnomalyRemedyPrimitives } from './AnomalyRemedyPrimitives.js';

/**
 * Merge-patch change set. `undefined` keeps a field, any other value replaces
 * it; optional single texts, guidance lists, `resources`, `confusedWith`,
 * `remedies`, `emergence`, `riskSeason` and `infectionCriteria` additionally
 * accept `null` to clear them. These three blocks are merged into the stored
 * block. `slug` is immutable after creation and is not part of the
 * set.
 */
export type AnomalyGuidanceChanges = {
  name?: string;
  category?: AnomalyCategory;
  scientificName?: string | null;
  description?: string | null;
  symptoms?: string[] | null;
  damage?: string[] | null;
  causes?: string[] | null;
  affectedCrops?: string[] | null;
  prevention?: string[] | null;
  treatment?: string[] | null;
  naturalEnemies?: string[] | null;
  resources?: SupportResourcePrimitives[] | null;
  confusedWith?: string[] | null;
  remedies?: AnomalyRemedyPrimitives[] | null;
  emergence?: PestEmergenceChanges | null;
  riskSeason?: RiskSeasonChanges | null;
  infectionCriteria?: InfectionCriteriaChanges | null;
};
