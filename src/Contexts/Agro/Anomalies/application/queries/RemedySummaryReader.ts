export type RemedySummaryView = {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly category: string;
  readonly actions?: readonly string[];
};

export interface RemedySummaryReader {
  findExistingSlugs(slugs: readonly string[]): Promise<readonly string[]>;
  findActiveSummariesBySlugs(
    slugs: readonly string[]
  ): Promise<readonly RemedySummaryView[]>;
}
