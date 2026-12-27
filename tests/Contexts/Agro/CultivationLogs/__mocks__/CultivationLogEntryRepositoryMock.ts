import type { CultivationLogEntry } from '../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/CultivationLogEntry.js';
import type { CultivationLogPage } from '../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/CultivationLogPage.js';
import type {
  CultivationLogPageQuery,
  CultivationLogType
} from '../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/types/index.js';
import type { CultivationLogEntryRepository } from '../../../../../src/Contexts/Agro/CultivationLogs/domain/repositories/interfaces/CultivationLogEntryRepository.js';
import { DomainConflictException } from '../../../../../src/Contexts/shared/domain/errors/index.js';
import type { Nullable } from '../../../../../src/shared/domain/types/Nullable.js';
import type { CalendarDate } from '../../../../../src/shared/domain/value-objects/CalendarDate.js';

export class CultivationLogEntryRepositoryMock implements CultivationLogEntryRepository {
  readonly findPageOwnedBy = jest.fn<
    Promise<CultivationLogPage>,
    [userId: string, query: CultivationLogPageQuery]
  >();

  readonly laterThanQueries: {
    userId: string;
    type: CultivationLogType;
    day: string;
  }[] = [];

  private readonly storage = new Map<string, CultivationLogEntry>();

  create(entry: CultivationLogEntry): Promise<void> {
    if (this.storage.has(entry.id)) {
      return Promise.reject(
        new DomainConflictException(`Entry already exists: ${entry.id}`)
      );
    }

    this.storage.set(entry.id, entry);
    return Promise.resolve();
  }

  deleteOwned(id: string, userId: string): Promise<boolean> {
    const isOwned = this.owned(id, userId) !== undefined;

    return Promise.resolve(isOwned && this.storage.delete(id));
  }

  findOwnedById(
    id: string,
    userId: string
  ): Promise<Nullable<CultivationLogEntry>> {
    return Promise.resolve(this.owned(id, userId) ?? null);
  }

  private owned(id: string, userId: string): CultivationLogEntry | undefined {
    const entry = this.storage.get(id);
    if (entry === undefined) return undefined;

    return entry.userId === userId ? entry : undefined;
  }

  findAllOwnedBy(userId: string): Promise<CultivationLogEntry[]> {
    return Promise.resolve(
      this.stored().filter((entry) => entry.userId === userId)
    );
  }

  findLaterThan(
    userId: string,
    type: CultivationLogType,
    day: CalendarDate
  ): Promise<CultivationLogEntry[]> {
    this.laterThanQueries.push({ userId, type, day: day.toString() });

    return Promise.resolve(
      this.stored().filter(
        (entry) =>
          entry.userId === userId &&
          entry.type === type &&
          day.isBefore(entry.date)
      )
    );
  }

  addToStorage(entry: CultivationLogEntry): void {
    this.storage.set(entry.id, entry);
  }

  stored(): CultivationLogEntry[] {
    return [...this.storage.values()];
  }
}
