export type PlantNames = {
  readonly id: string;
  readonly name: string;
  readonly scientificName: string;
};

/**
 * What the export needs from the catalog to name a user's plants: owned by
 * PersonalData, satisfied by the plant read side, so PersonalData never
 * imports Plants code.
 */
export interface PlantNameReader {
  /**
   * One read over plants in any status, soft-deleted ones included. Unknown
   * or non-UUID ids are simply missing from the result.
   */
  findNamesByIds(ids: readonly string[]): Promise<readonly PlantNames[]>;
}
