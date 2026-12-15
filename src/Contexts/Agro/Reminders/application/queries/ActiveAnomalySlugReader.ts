export interface ActiveAnomalySlugReader {
  /** The slugs among `slugs` that name an active anomaly. */
  findExistingSlugs(slugs: readonly string[]): Promise<readonly string[]>;
}
