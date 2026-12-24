export interface PlantLikesCounterRepository {
  /** Joins the active unit of work. */
  setLikesCount(plantId: string, count: number): Promise<void>;
  /** One like less on each plant, never below zero. Joins the active unit of work. */
  decrementMany(plantIds: readonly string[]): Promise<void>;
  getLikesCount(plantId: string): Promise<number>;
  getLikesCounts(plantIds: readonly string[]): Promise<Map<string, number>>;
}
