export type BedEntryDays<Day> = {
  sownAt: Day;
  boughtSeedlingPlantedAt?: Day | undefined;
  transplantedAt?: Day | undefined;
};

export const bedEntryDayOf = <Day>({
  sownAt,
  boughtSeedlingPlantedAt,
  transplantedAt
}: BedEntryDays<Day>): Day =>
  transplantedAt ?? boughtSeedlingPlantedAt ?? sownAt;
