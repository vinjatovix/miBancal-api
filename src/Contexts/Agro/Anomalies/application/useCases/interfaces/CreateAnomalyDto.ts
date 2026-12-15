import type { SupportResourcePrimitives } from '../../../../shared/domain/supportResource/index.js';
import type { PestEmergencePrimitives } from '../../../domain/emergence/index.js';
import type { AnomalyCategory } from '../../../domain/entities/types/AnomalyCategory.js';
import type { AnomalyRemedyPrimitives } from '../../../domain/entities/types/AnomalyRemedyPrimitives.js';
import type {
  InfectionCriteriaPrimitives,
  RiskSeasonPrimitives
} from '../../../domain/weatherRisk/index.js';

export interface CreateAnomalyDto {
  id: string;
  slug: string;
  name: string;
  category: AnomalyCategory;
  scientificName?: string;
  description?: string;
  symptoms?: string[];
  damage?: string[];
  causes?: string[];
  affectedCrops?: string[];
  prevention?: string[];
  treatment?: string[];
  naturalEnemies?: string[];
  resources?: SupportResourcePrimitives[];
  confusedWith?: string[];
  remedies?: AnomalyRemedyPrimitives[];
  emergence?: PestEmergencePrimitives;
  riskSeason?: RiskSeasonPrimitives;
  infectionCriteria?: InfectionCriteriaPrimitives;
}
