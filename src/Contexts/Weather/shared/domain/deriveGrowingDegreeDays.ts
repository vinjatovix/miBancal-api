export const GROWING_DEGREE_DAYS_BASE_CELSIUS = 0;
export const GROWING_DEGREE_DAYS_LIMIT_CELSIUS = 50;

type DailyExtremes = {
  min?: number;
  max?: number;
};

const roundToTenth = (value: number): number => Math.round(value * 10) / 10;

export const deriveGrowingDegreeDays = ({
  min,
  max
}: DailyExtremes): number | undefined => {
  if (min === undefined || max === undefined) {
    return undefined;
  }
  const cappedMax = Math.min(max, GROWING_DEGREE_DAYS_LIMIT_CELSIUS);
  const flooredMin = Math.max(min, GROWING_DEGREE_DAYS_BASE_CELSIUS);
  const degreeDays =
    (cappedMax + flooredMin) / 2 - GROWING_DEGREE_DAYS_BASE_CELSIUS;
  return roundToTenth(Math.max(0, degreeDays));
};
