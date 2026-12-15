export interface AffectedPlantsReader {
  countActiveNaming(anomalySlug: string): Promise<number>;
}
