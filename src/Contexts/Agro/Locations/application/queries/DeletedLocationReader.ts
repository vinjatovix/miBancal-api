export interface DeletedLocation {
  readonly id: string;
  readonly ownerId: string;
  readonly deletedBy: string;
  readonly deletedAt: Date;
}

export interface DeletedLocationReader {
  findLocationsWithActiveContents(
    deletedBefore: Date
  ): Promise<readonly DeletedLocation[]>;
}
