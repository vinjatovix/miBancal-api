import type {
  ArchiveSpendingEntry,
  ArchiveSpendingRepository
} from '../../../../../src/Contexts/Weather/History/domain/index.js';

export class InMemoryArchiveSpendingRepository implements ArchiveSpendingRepository {
  private readonly recorded: ArchiveSpendingEntry[] = [];

  record(entry: ArchiveSpendingEntry): Promise<void> {
    this.recorded.push({ ...entry });
    return Promise.resolve();
  }

  findSince(at: Date): Promise<ArchiveSpendingEntry[]> {
    return Promise.resolve(
      this.recorded
        .filter((entry) => entry.at.getTime() >= at.getTime())
        .map((entry) => ({ ...entry }))
    );
  }

  entries(): ReadonlyArray<ArchiveSpendingEntry> {
    return this.recorded;
  }
}
