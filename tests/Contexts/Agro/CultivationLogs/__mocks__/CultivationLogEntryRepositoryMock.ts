import type { CultivationLogEntry } from '../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/CultivationLogEntry.js';
import type { CultivationLogEntryRepository } from '../../../../../src/Contexts/Agro/CultivationLogs/domain/repositories/interfaces/CultivationLogEntryRepository.js';
import { DomainConflictException } from '../../../../../src/Contexts/shared/domain/errors/index.js';

export class CultivationLogEntryRepositoryMock implements CultivationLogEntryRepository {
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
    const entry = this.storage.get(id);

    return Promise.resolve(
      entry !== undefined && entry.userId === userId && this.storage.delete(id)
    );
  }

  findAllOwnedBy(userId: string): Promise<CultivationLogEntry[]> {
    return Promise.resolve(
      this.stored().filter((entry) => entry.userId === userId)
    );
  }

  addToStorage(entry: CultivationLogEntry): void {
    this.storage.set(entry.id, entry);
  }

  stored(): CultivationLogEntry[] {
    return [...this.storage.values()];
  }
}
