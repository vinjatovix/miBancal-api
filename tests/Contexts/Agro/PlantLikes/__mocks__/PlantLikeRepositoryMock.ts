import type { PlantLike } from '../../../../../src/Contexts/Agro/PlantLikes/domain/entities/PlantLike.js';
import type { PlantLikeRepository } from '../../../../../src/Contexts/Agro/PlantLikes/domain/repositories/interfaces/PlantLikeRepository.js';
import type { Nullable } from '../../../../../src/shared/domain/types/Nullable.js';

export class PlantLikeRepositoryMock implements PlantLikeRepository {
  private readonly likes: PlantLike[] = [];
  private readonly addMock =
    vi.fn<(...args: [PlantLike]) => Promise<boolean>>();
  private readonly removeMock =
    vi.fn<(...args: [string, string]) => Promise<boolean>>();
  private readonly findMock =
    vi.fn<(...args: [string, string]) => Promise<Nullable<PlantLike>>>();

  add(like: PlantLike): Promise<boolean> {
    return this.addMock(like);
  }

  remove(userId: string, plantId: string): Promise<boolean> {
    return this.removeMock(userId, plantId);
  }

  find(userId: string, plantId: string): Promise<Nullable<PlantLike>> {
    return this.findMock(userId, plantId);
  }

  findAllOwnedBy(userId: string): Promise<PlantLike[]> {
    return Promise.resolve(this.likes.filter((like) => like.userId === userId));
  }

  countForPlant(plantId: string): Promise<number> {
    return Promise.resolve(
      this.likes.filter((like) => like.plantId === plantId).length
    );
  }

  whenFindAllOwnedByReturn(...likes: PlantLike[]): void {
    this.likes.push(...likes);
  }
}
