import type { WeatherRiskView } from '../../../../../../src/Contexts/Agro/Anomalies/domain/weatherRisk/index.js';
import { InfectionCriteriaMother } from './InfectionCriteriaMother.js';
import { RiskSeasonMother } from './RiskSeasonMother.js';

const disease = (
  overrides: Partial<WeatherRiskView> = {}
): WeatherRiskView => ({
  slug: 'mildiu',
  name: 'Mildiu',
  category: 'disease',
  scientificName: 'Phytophthora infestans',
  riskSeason: RiskSeasonMother.summer(),
  infectionCriteria: InfectionCriteriaMother.hutton(),
  ...overrides
});

const pest = (overrides: Partial<WeatherRiskView> = {}): WeatherRiskView => ({
  slug: 'arana-roja',
  name: 'Araña roja',
  category: 'pest',
  scientificName: 'Tetranychus urticae',
  riskSeason: RiskSeasonMother.allYear(),
  ...overrides
});

export const WeatherRiskViewMother = {
  disease,
  pest,

  diseaseWithSeasonOnly: (
    overrides: Partial<WeatherRiskView> = {}
  ): WeatherRiskView => {
    const { infectionCriteria: _omitted, ...sheet } = disease(overrides);
    return sheet;
  },

  withoutScientificName: (): WeatherRiskView => {
    const { scientificName: _omitted, ...sheet } = pest();
    return sheet;
  }
};
