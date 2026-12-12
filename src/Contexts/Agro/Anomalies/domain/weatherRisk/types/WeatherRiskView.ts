import type { AnomalyRemedyPrimitives } from '../../entities/types/AnomalyRemedyPrimitives.js';
import type { InfectionCriteriaPrimitives } from './InfectionCriteriaPrimitives.js';
import type { RiskSeasonPrimitives } from './RiskSeasonPrimitives.js';

export type WeatherRiskCategory = 'disease' | 'pest';

export type WeatherRiskView = {
  readonly slug: string;
  readonly name: string;
  readonly category: WeatherRiskCategory;
  readonly scientificName?: string;
  readonly riskSeason: RiskSeasonPrimitives;
  readonly infectionCriteria?: InfectionCriteriaPrimitives;
  readonly remedies?: readonly AnomalyRemedyPrimitives[];
};
