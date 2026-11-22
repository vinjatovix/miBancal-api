import {
  isValidSoilLayer,
  orderSoilLayers,
  type SoilLayer
} from './SoilLayer.js';

export type VapourPressureDeficit = { max: number };

export type Photoperiod = {
  daylightSeconds?: number;
  sunshineSeconds?: number;
  sunrise?: string;
  sunset?: string;
};

export type MinMaxMean = {
  min?: number;
  max?: number;
  mean?: number;
};

export type DailyWind = {
  speedMax?: number;
  gustsMax?: number;
};

export type SolarRadiation = { shortwaveSum: number };

export type LeafWetness = { probabilityMean: number };

export type AgronomicMeasurements = {
  et0?: number;
  vpd?: VapourPressureDeficit;
  soilTemperature?: SoilLayer[];
  soilMoisture?: SoilLayer[];
  photoperiod?: Photoperiod;
  gdd?: number;
  relativeHumidity?: MinMaxMean;
  precipitationProbability?: MinMaxMean;
  precipitationHours?: number;
  wind?: DailyWind;
  solarRadiation?: SolarRadiation;
  weatherCode?: number;
  leafWetness?: LeafWetness;
};

export type StoredAgronomicMeasurements = Omit<
  AgronomicMeasurements,
  'gdd' | 'precipitationProbability' | 'leafWetness'
>;

export const LOCAL_DATE_TIME_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

const MAX_PERCENTAGE = 100;
const MAX_WMO_WEATHER_CODE = 99;

type Raw<T> =
  T extends ReadonlyArray<infer Item>
    ? ReadonlyArray<Raw<Item>>
    : T extends object
      ? { [K in keyof T]?: Raw<T[K]> | null | undefined }
      : T | null | undefined;

export type RawAgronomicMeasurements = Raw<AgronomicMeasurements>;

type Cleaner<T> = (raw: unknown) => T | undefined;

type CleanerTable<T> = { [K in keyof T]-?: Cleaner<Exclude<T[K], undefined>> };

const finiteNumber: Cleaner<number> = (raw) =>
  typeof raw === 'number' && Number.isFinite(raw) ? raw : undefined;

const nonNegativeNumber: Cleaner<number> = (raw) => {
  const value = finiteNumber(raw);
  return value !== undefined && value >= 0 ? value : undefined;
};

const percentage: Cleaner<number> = (raw) => {
  const value = nonNegativeNumber(raw);
  return value !== undefined && value <= MAX_PERCENTAGE ? value : undefined;
};

const wmoWeatherCode: Cleaner<number> = (raw) => {
  const value = nonNegativeNumber(raw);
  return value !== undefined &&
    Number.isInteger(value) &&
    value <= MAX_WMO_WEATHER_CODE
    ? value
    : undefined;
};

const localDateTime: Cleaner<string> = (raw) =>
  typeof raw === 'string' && LOCAL_DATE_TIME_PATTERN.test(raw)
    ? raw
    : undefined;

const isRecord = (raw: unknown): raw is Record<string, unknown> =>
  typeof raw === 'object' && raw !== null && !Array.isArray(raw);

const cleanWith =
  <T extends object>(table: CleanerTable<T>): Cleaner<T> =>
  (raw) => {
    if (!isRecord(raw)) {
      return undefined;
    }
    const entries = Object.entries<Cleaner<unknown>>(table).flatMap(
      ([key, clean]) => {
        const value = clean(raw[key]);
        return value === undefined ? [] : [[key, value] as const];
      }
    );
    return entries.length > 0 ? (Object.fromEntries(entries) as T) : undefined;
  };

const soilLayers: Cleaner<SoilLayer[]> = (raw) => {
  if (!Array.isArray(raw)) {
    return undefined;
  }
  const layers = raw.filter(
    (layer): layer is SoilLayer => isRecord(layer) && isValidSoilLayer(layer)
  );
  return layers.length > 0
    ? orderSoilLayers(
        layers.map(({ fromCm, toCm, mean }) => ({ fromCm, toCm, mean }))
      )
    : undefined;
};

const minMaxMean = cleanWith<MinMaxMean>({
  min: finiteNumber,
  max: finiteNumber,
  mean: finiteNumber
});

const cleanMeasurements = cleanWith<AgronomicMeasurements>({
  et0: nonNegativeNumber,
  vpd: cleanWith<VapourPressureDeficit>({ max: nonNegativeNumber }),
  soilTemperature: soilLayers,
  soilMoisture: soilLayers,
  photoperiod: cleanWith<Photoperiod>({
    daylightSeconds: nonNegativeNumber,
    sunshineSeconds: nonNegativeNumber,
    sunrise: localDateTime,
    sunset: localDateTime
  }),
  gdd: nonNegativeNumber,
  relativeHumidity: minMaxMean,
  precipitationProbability: minMaxMean,
  precipitationHours: nonNegativeNumber,
  wind: cleanWith<DailyWind>({
    speedMax: nonNegativeNumber,
    gustsMax: nonNegativeNumber
  }),
  solarRadiation: cleanWith<SolarRadiation>({
    shortwaveSum: nonNegativeNumber
  }),
  weatherCode: wmoWeatherCode,
  leafWetness: cleanWith<LeafWetness>({ probabilityMean: percentage })
});

export const cleanAgronomicMeasurements = (
  raw: RawAgronomicMeasurements | undefined
): AgronomicMeasurements | undefined => cleanMeasurements(raw);

export const toStoredAgronomicMeasurements = (
  raw: RawAgronomicMeasurements | undefined
): StoredAgronomicMeasurements | undefined => {
  const cleaned = cleanAgronomicMeasurements(raw);
  if (cleaned === undefined) {
    return undefined;
  }
  const {
    gdd: _gdd,
    precipitationProbability: _precipitationProbability,
    leafWetness: _leafWetness,
    ...stored
  } = cleaned;
  return Object.keys(stored).length > 0 ? stored : undefined;
};
