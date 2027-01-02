import type { CultivationLogEntry } from '../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/CultivationLogEntry.js';
import type { CultivationLogPage } from '../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/CultivationLogPage.js';
import {
  CROP_START_LOG_TYPES,
  type CultivationLogPageQuery,
  type CultivationLogType
} from '../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/types/index.js';
import type {
  CultivationLogEntryRepository,
  CropStartsQuery,
  CropStartWrites
} from '../../../../../src/Contexts/Agro/CultivationLogs/domain/repositories/interfaces/CultivationLogEntryRepository.js';
import type { GardenReach } from '../../../../../src/Contexts/Agro/LocationSharing/domain/GardenReach.js';
import type { GardenAuthor } from '../../../../../src/Contexts/Agro/shared/domain/GardenAuthor.js';
import { DomainConflictException } from '../../../../../src/Contexts/shared/domain/errors/index.js';
import type { Nullable } from '../../../../../src/shared/domain/types/Nullable.js';
import type { CalendarDate } from '../../../../../src/shared/domain/value-objects/CalendarDate.js';

export class CultivationLogEntryRepositoryMock implements CultivationLogEntryRepository {
  readonly findPageSeenFrom =
    vi.fn<
      (
        ...args: [reach: GardenReach, query: CultivationLogPageQuery]
      ) => Promise<CultivationLogPage>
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

  async createMany(entries: readonly CultivationLogEntry[]): Promise<void> {
    for (const entry of entries) {
      await this.create(entry);
    }
  }

  deleteOwned(id: string, userId: string): Promise<boolean> {
    const isOwned = this.owned(id, userId) !== undefined;

    return Promise.resolve(isOwned && this.storage.delete(id));
  }

  findOfAnyOwnerById(id: string): Promise<Nullable<CultivationLogEntry>> {
    return Promise.resolve(this.storage.get(id) ?? null);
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

  findAllRecordedForOthersBy({
    userId,
    username
  }: GardenAuthor): Promise<CultivationLogEntry[]> {
    return Promise.resolve(
      this.stored().filter(
        (entry) => entry.userId !== userId && entry.recordedBy === username
      )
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

  readonly cropStartsQueries: CropStartsQuery[] = [];

  findCropStarts(query: CropStartsQuery): Promise<CultivationLogEntry[]> {
    this.cropStartsQueries.push(query);
    const startTypes: readonly CultivationLogType[] = CROP_START_LOG_TYPES;

    return Promise.resolve(
      this.stored().filter(
        (entry) =>
          startTypes.includes(entry.type) &&
          entry.userId === query.userId &&
          query.bedIds.includes(entry.bedId) &&
          query.days.includes(entry.date.toString())
      )
    );
  }

  readonly cropStartWrites: CropStartWrites[] = [];

  async writeCropStarts(writes: CropStartWrites): Promise<void> {
    this.cropStartWrites.push(writes);
    await this.createMany(writes.created);
    for (const entry of writes.changed) this.storage.set(entry.id, entry);
    for (const { id } of writes.deleted) this.storage.delete(id);
  }

  addToStorage(entry: CultivationLogEntry): void {
    this.storage.set(entry.id, entry);
  }

  stored(): CultivationLogEntry[] {
    return [...this.storage.values()];
  }
}
