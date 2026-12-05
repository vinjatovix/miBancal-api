/** What a relation can match a plant by: its id, scientific name and family. */
export type PlantTaxonomy = {
  readonly id: string;
  readonly scientificName: string;
  readonly familyId?: string | undefined;
};
