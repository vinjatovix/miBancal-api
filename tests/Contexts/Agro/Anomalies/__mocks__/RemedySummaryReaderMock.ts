/* eslint-disable @typescript-eslint/require-await */
import type {
  RemedySummaryReader,
  RemedySummaryView
} from '../../../../../src/Contexts/Agro/Anomalies/application/queries/index.js';

export class RemedySummaryReaderMock implements RemedySummaryReader {
  private readonly findExistingSlugsMock = jest.fn();
  private readonly findActiveSummariesBySlugsMock = jest.fn();
  private readonly existingSlugs = new Set<string>();
  private readonly summaries = new Map<string, RemedySummaryView>();

  async findExistingSlugs(
    slugs: readonly string[]
  ): Promise<readonly string[]> {
    this.findExistingSlugsMock(slugs);

    return [...new Set(slugs)].filter((slug) => this.existingSlugs.has(slug));
  }

  async findActiveSummariesBySlugs(
    slugs: readonly string[]
  ): Promise<readonly RemedySummaryView[]> {
    this.findActiveSummariesBySlugsMock(slugs);

    return [...new Set(slugs)].flatMap((slug) => {
      const summary = this.summaries.get(slug);

      return summary ? [summary] : [];
    });
  }

  /* ---------- givens ---------- */

  givenExistingSlugs(...slugs: string[]): void {
    for (const slug of slugs) this.existingSlugs.add(slug);
  }

  givenSummaries(...summaries: RemedySummaryView[]): void {
    for (const summary of summaries) this.summaries.set(summary.slug, summary);
  }

  /* ---------- assertions ---------- */

  assertFindExistingSlugsCalledOnceWith(slugs: readonly string[]): void {
    expect(this.findExistingSlugsMock).toHaveBeenCalledTimes(1);
    expect(this.findExistingSlugsMock).toHaveBeenCalledWith(slugs);
  }

  assertFindExistingSlugsNotCalled(): void {
    expect(this.findExistingSlugsMock).not.toHaveBeenCalled();
  }

  assertFindActiveSummariesBySlugsCalledOnceWith(
    slugs: readonly string[]
  ): void {
    expect(this.findActiveSummariesBySlugsMock).toHaveBeenCalledTimes(1);
    expect(this.findActiveSummariesBySlugsMock).toHaveBeenCalledWith(slugs);
  }

  assertFindActiveSummariesBySlugsNotCalled(): void {
    expect(this.findActiveSummariesBySlugsMock).not.toHaveBeenCalled();
  }
}
