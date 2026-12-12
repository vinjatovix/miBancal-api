export interface PlantLikesCounterRepository {
  increment(plantId: string): Promise<void>;
  decrement(plantId: string): Promise<void>;
  /** One like less on each plant, never below zero. Joins the active unit of work. */
  decrementMany(plantIds: readonly string[]): Promise<void>;
  getLikesCount(plantId: string): Promise<number>;
  getLikesCounts(plantIds: readonly string[]): Promise<Map<string, number>>;
}
