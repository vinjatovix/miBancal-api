import type {
  PlantNameReader,
  PlantNames
} from '../../../../src/Contexts/PersonalData/application/index.js';

export class PlantNameReaderMock implements PlantNameReader {
  private readonly names: PlantNames[] = [];
  private readonly findNamesByIdsMock = vi.fn<
    (...args: [readonly string[]]) => Promise<readonly PlantNames[]>
  >((ids) =>
    Promise.resolve(this.names.filter((entry) => ids.includes(entry.id)))
  );

  findNamesByIds(ids: readonly string[]): Promise<readonly PlantNames[]> {
    return this.findNamesByIdsMock(ids);
  }

  whenFindNamesByIdsKnows(...names: PlantNames[]): void {
    this.names.push(...names);
  }

  assertFindNamesByIdsCalledOnceWith(ids: readonly string[]): void {
    expect(this.findNamesByIdsMock).toHaveBeenCalledTimes(1);
    expect(this.findNamesByIdsMock).toHaveBeenCalledWith(ids);
  }

  assertFindNamesByIdsNotCalled(): void {
    expect(this.findNamesByIdsMock).not.toHaveBeenCalled();
  }
}
