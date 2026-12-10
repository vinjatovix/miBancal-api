const OPEN_METEO_QUERY_PARAMETERS = {
  temperatureUnit: 'temperature_unit',
  precipitationUnit: 'precipitation_unit',
  forecastDays: 'forecast_days',
  pastDays: 'past_days',
  startDate: 'start_date',
  endDate: 'end_date'
} as const;

type WireNamedParameter = keyof typeof OPEN_METEO_QUERY_PARAMETERS;

const isWireNamed = (key: string): key is WireNamedParameter =>
  Object.hasOwn(OPEN_METEO_QUERY_PARAMETERS, key);

const toWireName = (key: string): string =>
  isWireNamed(key) ? OPEN_METEO_QUERY_PARAMETERS[key] : key;

export function toOpenMeteoQuery(
  params: Readonly<Record<string, string>>
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(params).map(([key, value]) => [toWireName(key), value])
  );
}
