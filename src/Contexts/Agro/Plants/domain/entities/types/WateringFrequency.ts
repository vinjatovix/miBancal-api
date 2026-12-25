export type WateringFrequency = 'daily' | 'weekly' | (string & {});

/** A `Map` so that a text such as `constructor` finds nothing. */
const DAYS_BETWEEN_WATERINGS: ReadonlyMap<string, number> = new Map([
  ['daily', 1],
  ['weekly', 7],
  ['biweekly', 14],
  ['monthly', 30]
]);

/** Days between two waterings; no answer for a text that names no period. */
export const wateringIntervalInDaysOf = (
  frequency: WateringFrequency
): number | undefined => DAYS_BETWEEN_WATERINGS.get(frequency);
