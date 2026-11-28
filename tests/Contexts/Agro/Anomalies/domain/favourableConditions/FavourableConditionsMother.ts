import type {
  FavourableConditionsChanges,
  FavourableConditionsPrimitives
} from '../../../../../../src/Contexts/Agro/Anomalies/domain/favourableConditions/index.js';

const SOURCE = 'UC IPM, Late blight of tomato, 2024, Pest Notes, Management';

const DEFAULT_HUMIDITY: FavourableConditionsChanges['humidity'] = { min: 85 };

const complete = (
  overrides: Partial<FavourableConditionsPrimitives> = {}
): FavourableConditionsPrimitives => ({
  temperature: { min: 15, max: 25 },
  consecutiveDays: 2,
  sources: [SOURCE],
  ...overrides
});

const withoutKey = (
  key: keyof FavourableConditionsPrimitives
): FavourableConditionsChanges => {
  const { [key]: _omitted, ...rest } = complete();
  return rest;
};

export const FavourableConditionsMother = {
  source: SOURCE,
  complete,

  humid: (minimum = 80): FavourableConditionsPrimitives =>
    complete({ humidity: { min: minimum } }),

  dry: (maximum = 50): FavourableConditionsPrimitives =>
    complete({ humidity: { max: maximum } }),

  wetLeaves: (minHours = 6): FavourableConditionsPrimitives =>
    complete({ wetLeaves: { minHours } }),

  approximate: (): FavourableConditionsPrimitives =>
    complete({ approximate: true }),

  fullyStated: (): FavourableConditionsPrimitives =>
    complete({
      humidity: { min: 80, max: 95 },
      wetLeaves: { minHours: 6 },
      approximate: true
    }),

  humidityOnly: (
    humidity: FavourableConditionsChanges['humidity'] = DEFAULT_HUMIDITY
  ): FavourableConditionsChanges => ({ humidity }),

  clearingHumidity: (): FavourableConditionsChanges => ({ humidity: null }),

  clearingWetLeaves: (): FavourableConditionsChanges => ({ wetLeaves: null }),

  notApproximate: (): FavourableConditionsChanges => ({ approximate: false }),

  clearingApproximate: (): FavourableConditionsChanges => ({
    approximate: null
  }),

  noSources: (): FavourableConditionsChanges => ({ sources: [] }),

  clearingSources: (): FavourableConditionsChanges => ({ sources: null }),

  withoutTemperature: (): FavourableConditionsChanges =>
    withoutKey('temperature'),

  withoutConsecutiveDays: (): FavourableConditionsChanges =>
    withoutKey('consecutiveDays')
};
