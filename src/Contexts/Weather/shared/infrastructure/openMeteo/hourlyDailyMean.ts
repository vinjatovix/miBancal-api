const LOCAL_DATE_LENGTH = 'YYYY-MM-DD'.length;
const MEAN_DECIMALS = 1000;

type Accumulator = { sum: number; count: number };

const roundMean = ({ sum, count }: Accumulator): number =>
  Math.round((sum / count) * MEAN_DECIMALS) / MEAN_DECIMALS;

export const hourlyDailyMean = (
  time: ReadonlyArray<string>,
  values: ReadonlyArray<number | null | undefined>
): Map<string, number> => {
  const accumulators = new Map<string, Accumulator>();

  time.forEach((instant, index) => {
    const value = values[index];
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      return;
    }
    const date = instant.slice(0, LOCAL_DATE_LENGTH);
    const accumulator = accumulators.get(date) ?? { sum: 0, count: 0 };
    accumulators.set(date, {
      sum: accumulator.sum + value,
      count: accumulator.count + 1
    });
  });

  return new Map(
    [...accumulators].map(([date, accumulator]) => [
      date,
      roundMean(accumulator)
    ])
  );
};
