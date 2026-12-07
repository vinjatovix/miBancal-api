const LOCAL_DATE_LENGTH = 'YYYY-MM-DD'.length;

const localDateOf = (instant: string): string =>
  instant.slice(0, LOCAL_DATE_LENGTH);

const isFiniteNumber = (value: number | null | undefined): value is number =>
  typeof value === 'number' && Number.isFinite(value);

const isCompleteDay = (
  values: ReadonlyArray<number | null | undefined>
): values is ReadonlyArray<number> => values.every(isFiniteNumber);

const valuesByDate = (
  time: ReadonlyArray<string>,
  values: ReadonlyArray<number | null | undefined>
): Map<string, Array<number | null | undefined>> => {
  const grouped = new Map<string, Array<number | null | undefined>>();
  time.forEach((instant, index) => {
    const date = localDateOf(instant);
    const hours = grouped.get(date) ?? [];
    hours.push(values[index]);
    grouped.set(date, hours);
  });
  return grouped;
};

export const hourlyDailyCount = (
  time: ReadonlyArray<string>,
  values: ReadonlyArray<number | null | undefined>,
  isCounted: (value: number) => boolean
): Map<string, number> =>
  new Map(
    [...valuesByDate(time, values)].flatMap(([date, hours]) =>
      isCompleteDay(hours)
        ? [[date, hours.filter(isCounted).length] as const]
        : []
    )
  );
