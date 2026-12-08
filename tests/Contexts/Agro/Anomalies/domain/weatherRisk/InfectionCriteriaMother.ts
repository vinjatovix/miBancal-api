import type {
  InfectionCriteriaChanges,
  InfectionCriteriaPrimitives,
  MeanTemperatureBandPrimitives
} from '../../../../../../src/Contexts/Agro/Anomalies/domain/weatherRisk/index.js';

const SOURCE = 'Hutton criteria, AHDB, Blight forecasting, 2017';

const criteria = (
  overrides: Partial<InfectionCriteriaPrimitives> = {}
): InfectionCriteriaPrimitives => ({
  minimumTemperature: 10,
  humidHours: 6,
  consecutiveDays: 2,
  sources: [SOURCE],
  ...overrides
});

const withoutKey = (
  key: keyof InfectionCriteriaPrimitives
): InfectionCriteriaChanges => {
  const { [key]: _omitted, ...rest } = criteria();
  return rest;
};

export const InfectionCriteriaMother = {
  source: SOURCE,

  hutton: (
    overrides: Partial<InfectionCriteriaPrimitives> = {}
  ): InfectionCriteriaPrimitives => criteria(overrides),

  withMeanBand: (min = 15, max = 25): InfectionCriteriaPrimitives => {
    const { minimumTemperature: _omitted, ...rest } = criteria();
    return { ...rest, meanTemperature: { min, max } };
  },

  withOpenMeanBand: (
    band: MeanTemperatureBandPrimitives
  ): InfectionCriteriaPrimitives => {
    const { minimumTemperature: _omitted, ...rest } = criteria();
    return { ...rest, meanTemperature: band };
  },

  withPrecipitation: (millimetres = 2): InfectionCriteriaPrimitives =>
    criteria({ minimumPrecipitation: millimetres }),

  rainOnly: (millimetres = 10): InfectionCriteriaPrimitives => {
    const { humidHours: _omitted, ...rest } = criteria();
    return { ...rest, minimumPrecipitation: millimetres };
  },

  threeDays: (): InfectionCriteriaPrimitives =>
    criteria({ consecutiveDays: 3 }),

  oneDay: (): InfectionCriteriaPrimitives => criteria({ consecutiveDays: 1 }),

  approximate: (): InfectionCriteriaPrimitives =>
    criteria({ approximate: true }),

  withoutMoistureRequirement: (): InfectionCriteriaChanges =>
    withoutKey('humidHours'),

  withoutConsecutiveDays: (): InfectionCriteriaChanges =>
    withoutKey('consecutiveDays'),

  withoutTemperatureRequirement: (): InfectionCriteriaChanges =>
    withoutKey('minimumTemperature')
};
