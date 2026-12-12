export type PlantAnomalyList = {
  readonly id: string;
  readonly slug: string;
  readonly anomalies?: readonly string[];
};

export interface PlantAnomalyListReader {
  /**
   * The stored slug and anomaly list of the plants among `ids`, whatever their
   * status: a retired plant is still returned. Unknown ids, and ids that are
   * not UUIDs, are simply missing from the result.
   */
  findAnomalyListsByIds(
    ids: readonly string[]
  ): Promise<readonly PlantAnomalyList[]>;
}
