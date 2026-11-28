// Day 0 of the following month is the last day of `month` (1 to 12).
export const daysInMonth = (year: number, month: number): number =>
  new Date(Date.UTC(year, month, 0)).getUTCDate();
