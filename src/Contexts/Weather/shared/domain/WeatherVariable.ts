export const WEATHER_VARIABLES = [
  'et0',
  'vpd',
  'soilTemperature',
  'soilMoisture',
  'photoperiod',
  'gdd',
  'relativeHumidity',
  'precipitationProbability',
  'precipitationHours',
  'wind',
  'solarRadiation',
  'weatherCode',
  'leafWetness',
  'moon'
] as const;

export type WeatherVariable = (typeof WEATHER_VARIABLES)[number];

export type WeatherVariableSelection = ReadonlySet<WeatherVariable>;

export const EMPTY_WEATHER_VARIABLE_SELECTION: WeatherVariableSelection =
  new Set<WeatherVariable>();
