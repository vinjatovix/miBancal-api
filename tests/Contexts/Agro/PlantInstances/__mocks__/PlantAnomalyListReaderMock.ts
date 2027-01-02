import type { Mock } from 'vitest';

import type {
  PlantAnomalyList,
  PlantAnomalyListReader
} from '../../../../../src/Contexts/Agro/PlantInstances/application/queries/index.js';

export class PlantAnomalyListReaderMock implements PlantAnomalyListReader {
  readonly findAnomalyListsByIdsMock: Mock = vi.fn();
  private readonly lists = new Map<string, PlantAnomalyList>();

  findAnomalyListsByIds(
    ids: readonly string[]
  ): Promise<readonly PlantAnomalyList[]> {
    this.findAnomalyListsByIdsMock(ids);

    return Promise.resolve(
      ids.flatMap((id) => {
        const list = this.lists.get(id);

        return list ? [list] : [];
      })
    );
  }

  given(...lists: PlantAnomalyList[]): void {
    for (const list of lists) {
      this.lists.set(list.id, list);
    }
  }

  assertCalledOnceWith(ids: readonly string[]): void {
    expect(this.findAnomalyListsByIdsMock).toHaveBeenCalledTimes(1);
    expect(this.findAnomalyListsByIdsMock).toHaveBeenCalledWith(ids);
  }

  assertNotCalled(): void {
    expect(this.findAnomalyListsByIdsMock).not.toHaveBeenCalled();
  }
}
