/* eslint-disable @typescript-eslint/require-await */
import type { AffectedPlantsReader } from '../../../../../src/Contexts/Agro/Anomalies/application/queries/index.js';

export class AffectedPlantsReaderMock implements AffectedPlantsReader {
  private readonly countActiveNamingMock = jest.fn();
  private activePlantCount = 0;

  async countActiveNaming(anomalySlug: string): Promise<number> {
    this.countActiveNamingMock(anomalySlug);

    return this.activePlantCount;
  }

  /* ---------- givens ---------- */

  givenActivePlantsNaming(count: number): void {
    this.activePlantCount = count;
  }

  /* ---------- assertions ---------- */

  assertCountActiveNamingCalledOnceWith(anomalySlug: string): void {
    expect(this.countActiveNamingMock).toHaveBeenCalledTimes(1);
    expect(this.countActiveNamingMock).toHaveBeenCalledWith(anomalySlug);
  }

  assertCountActiveNamingNotCalled(): void {
    expect(this.countActiveNamingMock).not.toHaveBeenCalled();
  }
}
