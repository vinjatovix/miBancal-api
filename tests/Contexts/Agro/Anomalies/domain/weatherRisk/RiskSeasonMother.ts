import type {
  MeanTemperatureBandPrimitives,
  RiskSeasonChanges,
  RiskSeasonPrimitives
} from '../../../../../../src/Contexts/Agro/Anomalies/domain/weatherRisk/index.js';

const SOURCE = 'MAPA, Guía de Gestión Integrada de Plagas: Hortícolas, 2015';

const SUMMER_MONTHS = [5, 6, 7, 8, 9];
const ALL_YEAR = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const OCTOBER_TO_APRIL = [1, 2, 3, 4, 10, 11, 12];

const DEFAULT_BAND: MeanTemperatureBandPrimitives = { min: 12, max: 30 };

const season = (
  overrides: Partial<RiskSeasonPrimitives> = {}
): RiskSeasonPrimitives => ({
  months: SUMMER_MONTHS,
  meanTemperature: DEFAULT_BAND,
  sources: [SOURCE],
  ...overrides
});

const withoutKey = (key: keyof RiskSeasonPrimitives): RiskSeasonChanges => {
  const { [key]: _omitted, ...rest } = season();
  return rest;
};

export const RiskSeasonMother = {
  source: SOURCE,

  summer: (
    overrides: Partial<RiskSeasonPrimitives> = {}
  ): RiskSeasonPrimitives => season(overrides),

  wrappingYearEnd: (
    overrides: Partial<RiskSeasonPrimitives> = {}
  ): RiskSeasonPrimitives => season({ months: OCTOBER_TO_APRIL, ...overrides }),

  allYear: (
    overrides: Partial<RiskSeasonPrimitives> = {}
  ): RiskSeasonPrimitives => season({ months: ALL_YEAR, ...overrides }),

  withBand: (
    min: number,
    max: number,
    overrides: Partial<RiskSeasonPrimitives> = {}
  ): RiskSeasonPrimitives =>
    season({ meanTemperature: { min, max }, ...overrides }),

  withMinimumOnly: (
    min: number,
    overrides: Partial<RiskSeasonPrimitives> = {}
  ): RiskSeasonPrimitives => season({ meanTemperature: { min }, ...overrides }),

  withMaximumOnly: (
    max: number,
    overrides: Partial<RiskSeasonPrimitives> = {}
  ): RiskSeasonPrimitives => season({ meanTemperature: { max }, ...overrides }),

  approximate: (): RiskSeasonPrimitives => season({ approximate: true }),

  withoutMonths: (): RiskSeasonChanges => withoutKey('months'),

  withoutMeanTemperature: (): RiskSeasonChanges => withoutKey('meanTemperature')
};
