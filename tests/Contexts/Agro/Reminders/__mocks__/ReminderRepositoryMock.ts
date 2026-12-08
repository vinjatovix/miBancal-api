/* eslint-disable @typescript-eslint/require-await */

import type { Reminder } from '../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import type { ReminderFilter } from '../../../../../src/Contexts/Agro/Reminders/domain/entities/types/ReminderFilter.js';
import type { ReminderPrimitives } from '../../../../../src/Contexts/Agro/Reminders/domain/entities/types/ReminderPrimitives.js';
import type { ReminderRepository } from '../../../../../src/Contexts/Agro/Reminders/domain/repositories/interfaces/ReminderRepository.js';
import { reminderDomainMapper } from '../../../../../src/Contexts/Agro/Reminders/mappers/reminderDomainMapper.js';
import { DomainConflictException } from '../../../../../src/Contexts/shared/domain/errors/index.js';
import type { PaginatedResult } from '../../../../../src/shared/domain/query/interfaces/PaginatedResult.js';
import type { QueryOptions } from '../../../../../src/shared/domain/query/interfaces/QueryOptions.js';
import type { Nullable } from '../../../../../src/shared/domain/types/Nullable.js';
import { BaseMongoCrudRepositoryMock } from '../../__mocks__/BaseMongoCrudRepositoryMock.js';

export class ReminderRepositoryMock
  extends BaseMongoCrudRepositoryMock<Reminder, ReminderPrimitives>
  implements ReminderRepository
{
  private readonly createMock = jest.fn();
  private readonly findOwnedByIdMock = jest.fn();
  private readonly listOwnedMock = jest.fn();
  private readonly deleteMock = jest.fn();
  private deleteOutcome: boolean | undefined;

  async create(reminder: Reminder): Promise<void> {
    this.createMock(reminder);

    if (this.storage.has(reminder.id)) {
      throw new DomainConflictException(
        `Reminder already exists: ${reminder.id}`
      );
    }

    this.addToStorage(reminder);
  }

  async findOwnedById(id: string, userId: string): Promise<Nullable<Reminder>> {
    this.findOwnedByIdMock(id, userId);

    const reminder = this.storage.get(id);

    return reminder && reminder.userId === userId
      ? this.toDomain(this.toPrimitives(reminder))
      : null;
  }

  async listOwned(
    options: QueryOptions<ReminderFilter>
  ): Promise<PaginatedResult<Reminder>> {
    this.listOwnedMock(options);

    const owner = options.filter?.userId.eq;
    const data = Array.from(this.storage.values()).filter(
      (reminder) => reminder.userId === owner
    );

    return {
      data,
      pagination: {
        totalItems: data.length,
        page: options.pagination?.page ?? 1,
        limit: options.pagination?.limit ?? data.length,
        totalPages: 1
      }
    };
  }

  async findPendingForCrop(
    userId: string,
    plantInstanceId: string
  ): Promise<Reminder[]> {
    return Array.from(this.storage.values())
      .filter(
        (reminder) =>
          reminder.userId === userId &&
          reminder.toPrimitives().plantInstanceId === plantInstanceId &&
          reminder.isPending()
      )
      .map((reminder) => this.toDomain(this.toPrimitives(reminder)));
  }

  async delete(id: string, expectedVersion: number): Promise<boolean> {
    this.deleteMock(id, expectedVersion);

    if (this.deleteOutcome !== undefined) return this.deleteOutcome;

    const reminder = this.storage.get(id);
    if (reminder?.version !== expectedVersion) return false;

    this.storage.delete(id);
    return true;
  }

  simulateConcurrentDelete(): void {
    this.deleteOutcome = false;
  }

  protected toDomain(primitives: ReminderPrimitives): Reminder {
    return reminderDomainMapper.fromPrimitives(primitives);
  }

  protected toPrimitives(entity: Reminder): ReminderPrimitives {
    return reminderDomainMapper.toPrimitives(entity);
  }

  protected entityName(): string {
    return 'Reminder';
  }

  assertNothingCreated(): void {
    expect(this.createMock).not.toHaveBeenCalled();
  }

  assertListOwnedHasBeenCalledWith(options: unknown): void {
    expect(this.listOwnedMock).toHaveBeenCalledWith(options);
  }

  assertDeleteHasBeenCalledWith(id: string, expectedVersion: number): void {
    expect(this.deleteMock).toHaveBeenCalledWith(id, expectedVersion);
  }

  assertDeleteNotCalled(): void {
    expect(this.deleteMock).not.toHaveBeenCalled();
  }
}
