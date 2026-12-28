export type BedEntryDays<Day> = {
  sownAt: Day;
  boughtSeedlingPlantedAt?: Day | undefined;
  arrivedAt?: Day | undefined;
  transplantedAt?: Day | undefined;
};

export const bedEntryDayOf = <Day>({
  sownAt,
  boughtSeedlingPlantedAt,
  arrivedAt,
  transplantedAt
}: BedEntryDays<Day>): Day =>
  transplantedAt ?? arrivedAt ?? boughtSeedlingPlantedAt ?? sownAt;
