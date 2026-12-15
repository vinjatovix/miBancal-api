export type PlantRotationTraits = {
  readonly id: string;
  readonly familyId: string;
  readonly genus?: string;
  readonly spacingCm: { min: number; max: number };
};

export interface PlantRotationTraitsReader {
  /**
   * The family, genus and spacing of the plants among `ids`, whatever their
   * status: a retired plant is still returned. Unknown ids, and ids that are
   * not UUIDs, are simply missing from the result.
   */
  findRotationTraitsByIds(
    ids: readonly string[]
  ): Promise<readonly PlantRotationTraits[]>;
}
