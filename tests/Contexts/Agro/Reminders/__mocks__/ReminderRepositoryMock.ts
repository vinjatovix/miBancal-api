import type { BedReach } from '../../../../../src/Contexts/Agro/LocationSharing/domain/GardenReach.js';
import type { Reminder } from '../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import type { ReminderPrimitives } from '../../../../../src/Contexts/Agro/Reminders/domain/entities/types/ReminderPrimitives.js';
import type { LoggedEntryKey } from '../../../../../src/Contexts/Agro/Reminders/domain/LoggedAction.js';
import type {
  ReminderListOptions,
  ReminderRepository
} from '../../../../../src/Contexts/Agro/Reminders/domain/repositories/interfaces/ReminderRepository.js';
import { reminderDomainMapper } from '../../../../../src/Contexts/Agro/Reminders/mappers/reminderDomainMapper.js';
import type { GardenAuthor } from '../../../../../src/Contexts/Agro/shared/domain/GardenAuthor.js';
import { DomainConflictException } from '../../../../../src/Contexts/shared/domain/errors/index.js';
import type { PaginatedResult } from '../../../../../src/shared/domain/query/interfaces/PaginatedResult.js';
import type { Nullable } from '../../../../../src/shared/domain/types/Nullable.js';
import { BaseMongoCrudRepositoryMock } from '../../__mocks__/BaseMongoCrudRepositoryMock.js';

export class ReminderRepositoryMock
  extends BaseMongoCrudRepositoryMock<Reminder, ReminderPrimitives>
  implements ReminderRepository
{
  private readonly createMock = jest.fn();
  private readonly listWithinMock = jest.fn();
  private readonly deleteMock = jest.fn();
  private readonly findPendingForBedMock = jest.fn();
  private readonly findPendingWithCropsForBedMock = jest.fn();
  private readonly findPendingForCropsMock = jest.fn();
  private deleteOutcome: boolean | undefined;

  create(reminder: Reminder): Promise<void> {
    this.createMock(reminder);

    if (this.storage.has(reminder.id)) {
      return Promise.reject(
        new DomainConflictException(`Reminder already exists: ${reminder.id}`)
      );
    }

    this.addToStorage(reminder);
    return Promise.resolve();
  }

  findOfAnyOwnerById(id: string): Promise<Nullable<Reminder>> {
    const reminder = this.storage.get(id);

    return Promise.resolve(
      reminder === undefined ? null : this.toDomain(this.toPrimitives(reminder))
    );
  }

  /** Applies the reach and not the filter, which the use cases only pass on. */
  listWithin(
    { ownerId, sharedBeds }: BedReach,
    options: ReminderListOptions
  ): Promise<PaginatedResult<Reminder>> {
    this.listWithinMock({ ownerId, sharedBeds }, options);

    const data = Array.from(this.storage.values()).filter(
      ({ userId, target }) =>
        userId === ownerId ||
        sharedBeds.some(
          (beds) =>
            beds.ownerId === userId && beds.bedIds.includes(target.bedId)
        )
    );

    return Promise.resolve({
      data,
      pagination: {
        totalItems: data.length,
        page: options.pagination?.page ?? 1,
        limit: options.pagination?.limit ?? data.length,
        totalPages: 1
      }
    });
  }

  findAllOwnedBy(userId: string): Promise<Reminder[]> {
    return Promise.resolve(
      Array.from(this.storage.values())
        .filter((reminder) => reminder.userId === userId)
        .map((reminder) => this.toDomain(this.toPrimitives(reminder)))
    );
  }

  findAllPlannedForOthersBy({
    userId,
    username
  }: GardenAuthor): Promise<Reminder[]> {
    return Promise.resolve(
      Array.from(this.storage.values()).filter(
        (reminder) =>
          reminder.userId !== userId && reminder.createdByPerson(username)
      )
    );
  }

  findPendingForBed(userId: string, bedId: string): Promise<Reminder[]> {
    this.findPendingForBedMock(userId, bedId);

    return Promise.resolve(
      this.pendingOf(
        userId,
        (primitives) => primitives.scope === 'bed' && primitives.bedId === bedId
      )
    );
  }

  findPendingWithCropsForBed(
    userId: string,
    bedId: string
  ): Promise<Reminder[]> {
    this.findPendingWithCropsForBedMock(userId, bedId);

    return Promise.resolve(
      this.pendingOf(
        userId,
        (primitives) =>
          primitives.scope === 'crops' && primitives.bedId === bedId
      )
    );
  }

  findPendingForCrops(
    userId: string,
    plantInstanceIds: string[]
  ): Promise<Reminder[]> {
    this.findPendingForCropsMock(userId, plantInstanceIds);

    return Promise.resolve(
      this.pendingOf(
        userId,
        (primitives) =>
          primitives.plantInstanceIds?.some((id) =>
            plantInstanceIds.includes(id)
          ) ?? false
      )
    );
  }

  findPendingFollowUpsOf(
    userId: string,
    reminderIds: readonly string[]
  ): Promise<Reminder[]> {
    return Promise.resolve(
      this.pendingOf(
        userId,
        ({ cause }) =>
          cause?.kind === 'followUp' &&
          reminderIds.includes(cause.previousReminderId)
      )
    );
  }

  findClosedByEntry(
    userId: string,
    entry: LoggedEntryKey
  ): Promise<Reminder[]> {
    return Promise.resolve(
      Array.from(this.storage.values())
        .filter(
          (reminder) => reminder.userId === userId && reminder.isClosedBy(entry)
        )
        .map((reminder) => this.toDomain(this.toPrimitives(reminder)))
    );
  }

  delete(id: string, expectedVersion: number): Promise<boolean> {
    this.deleteMock(id, expectedVersion);

    if (this.deleteOutcome !== undefined)
      return Promise.resolve(this.deleteOutcome);

    const reminder = this.storage.get(id);
    if (reminder?.version !== expectedVersion) return Promise.resolve(false);

    this.storage.delete(id);
    return Promise.resolve(true);
  }

  simulateConcurrentDelete(): void {
    this.deleteOutcome = false;
  }

  private pendingOf(
    userId: string,
    matches: (primitives: ReminderPrimitives) => boolean
  ): Reminder[] {
    return Array.from(this.storage.values())
      .filter(
        (reminder) =>
          reminder.userId === userId &&
          reminder.isPending() &&
          matches(reminder.toPrimitives())
      )
      .map((reminder) => this.toDomain(this.toPrimitives(reminder)));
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

  assertListWithinHasBeenCalledWith(reach: unknown, options: unknown): void {
    expect(this.listWithinMock.mock.calls).toEqual([[reach, options]]);
  }

  assertDeleteHasBeenCalledWith(id: string, expectedVersion: number): void {
    expect(this.deleteMock).toHaveBeenCalledWith(id, expectedVersion);
  }

  assertDeleteNotCalled(): void {
    expect(this.deleteMock).not.toHaveBeenCalled();
  }

  assertFindPendingForBedHasBeenCalledWith(
    userId: string,
    bedId: string
  ): void {
    expect(this.findPendingForBedMock).toHaveBeenCalledWith(userId, bedId);
  }

  assertFindPendingForBedNotCalled(): void {
    expect(this.findPendingForBedMock).not.toHaveBeenCalled();
  }

  assertFindPendingWithCropsForBedHasBeenCalledWith(
    userId: string,
    bedId: string
  ): void {
    expect(this.findPendingWithCropsForBedMock).toHaveBeenCalledWith(
      userId,
      bedId
    );
  }

  assertFindPendingWithCropsForBedNotCalled(): void {
    expect(this.findPendingWithCropsForBedMock).not.toHaveBeenCalled();
  }

  assertFindPendingForCropsHasBeenCalledWith(
    userId: string,
    plantInstanceIds: string[]
  ): void {
    expect(this.findPendingForCropsMock).toHaveBeenCalledWith(
      userId,
      plantInstanceIds
    );
  }

  assertFindPendingForCropsNotCalled(): void {
    expect(this.findPendingForCropsMock).not.toHaveBeenCalled();
  }
}
