/* eslint-disable @typescript-eslint/require-await */
import type {
  PlantRotationTraits,
  PlantRotationTraitsReader
} from '../../../../../src/Contexts/Agro/PlantInstances/application/queries/index.js';

export class PlantRotationTraitsReaderMock implements PlantRotationTraitsReader {
  readonly receivedIds: Array<readonly string[]> = [];
  private readonly traits = new Map<string, PlantRotationTraits>();

  async findRotationTraitsByIds(
    ids: readonly string[]
  ): Promise<readonly PlantRotationTraits[]> {
    this.receivedIds.push(ids);

    return ids.flatMap((id) => {
      const traits = this.traits.get(id);

      return traits ? [traits] : [];
    });
  }

  given(...traits: PlantRotationTraits[]): void {
    for (const plant of traits) {
      this.traits.set(plant.id, plant);
    }
  }
}
