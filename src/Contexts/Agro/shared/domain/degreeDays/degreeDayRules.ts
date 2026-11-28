export type RejectField = (field: string, reason: string) => never;

export const BASE_TEMPERATURE_RANGE = { min: -5, max: 35 } as const;
export const UPPER_CUTOFF_MAX = 50;
export const SOURCES_MAX = 200;

export const checkBaseTemperature = (
  value: number,
  reject: RejectField
): void => {
  const { min, max } = BASE_TEMPERATURE_RANGE;

  if (!Number.isFinite(value) || value < min || value > max) {
    reject('baseTemperature', `must be between ${min} and ${max} °C`);
  }
};

export const checkUpperCutoff = (
  value: number,
  base: number,
  reject: RejectField
): void => {
  if (!Number.isFinite(value) || value > UPPER_CUTOFF_MAX) {
    reject('upperCutoff', `must be a number not above ${UPPER_CUTOFF_MAX} °C`);
  }
  if (value <= base) {
    reject('upperCutoff', 'must be greater than the base temperature');
  }
};

export const normaliseCitations = (
  sources: readonly string[],
  text: (value: string, field: string) => string,
  reject: RejectField
): string[] => {
  if (sources.length > SOURCES_MAX) {
    reject('sources', `cannot exceed ${SOURCES_MAX} citations`);
  }
  const trimmed = sources.map((source, index) =>
    text(source, `sources.${index}`)
  );
  const keys = new Set(trimmed.map((source) => source.toLowerCase()));
  if (keys.size !== trimmed.length) {
    reject('sources', 'cannot repeat a citation');
  }
  return trimmed;
};
